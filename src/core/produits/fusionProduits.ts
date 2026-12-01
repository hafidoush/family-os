/**
 * Fusion des produits en double, à partir d'un plan calculé hors de l'app
 * (PLAN_Fusion_Produits.json) et validé par l'utilisatrice.
 *
 * Règles :
 * - Le plan est revérifié au moment de l'appliquer : un produit renommé ou
 *   supprimé depuis est ignoré (et signalé), jamais forcé.
 * - Tout ce qui pointe vers un exemplaire absorbé est réattaché au produit gardé,
 *   tel que la base est AU MOMENT de l'application (ingrédients, courses,
 *   préparations, matériel d'activités, réceptions, imports IA).
 * - Les exemplaires absorbés vont à la corbeille (suppression douce). Rien n'est
 *   effacé définitivement.
 * - simulation = true : calcule tout, n'écrit rien.
 */
import type Dexie from 'dexie'
import { db } from '../db/database'
import { softDeleteFields } from '../db/helpers'

export const PLAN_FORMAT = 'family-os-plan-fusion-produits'

export interface PlanFusion {
  format: typeof PLAN_FORMAT
  version: number
  base?: string
  fusions: { nom: string; garder: string; absorber: string[]; categorie: string | null }[]
  rayons: { nom: string; id: string; categorie: string }[]
  supprimer: string[]
}

export interface ResultatFusion {
  fusions: number
  produitsAbsorbes: number
  ingredients: number
  courses: number
  autresLiens: number
  /** Recettes qui auront deux lignes du même produit À CAUSE de la fusion (elles n'en avaient pas avant). */
  recettesAvecProduitEnDouble: string[]
  rayons: number
  supprimes: number
  ignores: { nom: string; raison: string }[]
  /** Lignes écrites sur l'appareil dont l'envoi immédiat au cloud a échoué (retentées par la synchronisation). */
  envoisEchoues: number
}

export function lirePlan(texte: string): PlanFusion {
  let plan: PlanFusion
  try { plan = JSON.parse(texte) } catch { throw new Error('Fichier illisible : ce n\'est pas un JSON valide.') }
  if (plan?.format !== PLAN_FORMAT || !Array.isArray(plan.fusions) || !Array.isArray(plan.rayons) || !Array.isArray(plan.supprimer)) {
    throw new Error('Ce fichier n\'est pas un plan de fusion des produits.')
  }
  return plan
}

/** Même normalisation que le calcul du plan : casse, accents, œ, apostrophes, tirets, ponctuation. */
export function normaliserPourFusion(nom: string): string {
  return nom.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’']/g, ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[-–—()®,]/g, ' ').replace(/\s+/g, ' ').trim()
}

function memeNom(a: string, b: string): boolean {
  const x = normaliserPourFusion(a), y = normaliserPourFusion(b)
  return x === y || x === y + 's' || x === y + 'x' || y === x + 's' || y === x + 'x'
}

type Ligne = Record<string, unknown>

/** Remplace, à n'importe quelle profondeur, les valeurs des clés `cles` présentes dans `vers`. */
function remplacerProfond(valeur: unknown, cles: Set<string>, vers: Map<string, string>): { valeur: unknown; n: number } {
  if (Array.isArray(valeur)) {
    let n = 0
    const out = valeur.map(v => { const r = remplacerProfond(v, cles, vers); n += r.n; return r.valeur })
    return { valeur: n ? out : valeur, n }
  }
  if (valeur && typeof valeur === 'object' && !(valeur instanceof Date)) {
    let n = 0
    const out: Ligne = {}
    for (const [k, v] of Object.entries(valeur)) {
      if (cles.has(k) && typeof v === 'string' && vers.has(v)) { out[k] = vers.get(v); n++ }
      else { const r = remplacerProfond(v, cles, vers); out[k] = r.valeur; n += r.n }
    }
    return { valeur: n ? out : valeur, n }
  }
  return { valeur, n: 0 }
}

export interface OptionsFusionProduits {
  simulation: boolean
  suspendreSync?: (actif: boolean) => void
  envoyer?: (table: string, row: Ligne) => Promise<void>
}

export async function appliquerPlanFusion(
  plan: PlanFusion,
  options: OptionsFusionProduits,
  database: Dexie = db,
): Promise<ResultatFusion> {
  const now = new Date()
  const res: ResultatFusion = { fusions: 0, produitsAbsorbes: 0, ingredients: 0, courses: 0, autresLiens: 0, recettesAvecProduitEnDouble: [], rayons: 0, supprimes: 0, ignores: [], envoisEchoues: 0 }
  const existe = (t: string) => database.tables.some(x => x.name === t)

  const produits = new Map<string, Ligne>((await database.table('produits').toArray()).map((p: Ligne) => [p.id as string, p]))
  const vivant = (p?: Ligne) => !!p && !p.deletedAt
  const modifies = new Map<string, Map<string, Ligne>>() // table → id → ligne modifiée
  const modifier = (table: string, ligne: Ligne) => {
    if (!modifies.has(table)) modifies.set(table, new Map())
    modifies.get(table)!.set(ligne.id as string, { ...ligne, updatedAt: now })
  }
  const vers = new Map<string, string>()          // id absorbé → id gardé
  const nouvelleCategorie = new Map<string, string>() // id produit → rayon final

  // 1. Fusions
  for (const f of plan.fusions) {
    const garde = produits.get(f.garder)
    if (!vivant(garde) || !memeNom(String(garde!.nom ?? ''), f.nom)) {
      res.ignores.push({ nom: f.nom, raison: 'produit gardé supprimé ou renommé depuis le calcul du plan' })
      continue
    }
    const absorbes = f.absorber
      .map(id => produits.get(id))
      .filter((p): p is Ligne => vivant(p) && memeNom(String(p!.nom ?? ''), f.nom))
    const fusionne: Ligne = { ...garde }
    for (const a of absorbes) {
      vers.set(a.id as string, f.garder)
      for (const champ of ['marque', 'notes', 'unite']) if (!fusionne[champ] && a[champ]) fusionne[champ] = a[champ]
      if (typeof a.stockActuel === 'number') fusionne.stockActuel = ((fusionne.stockActuel as number) ?? 0) + a.stockActuel
      if (typeof a.frequenceAchat === 'number') fusionne.frequenceAchat = ((fusionne.frequenceAchat as number) ?? 0) + a.frequenceAchat
      modifier('produits', { ...a, ...softDeleteFields() })
    }
    if (f.categorie) {
      fusionne.categorie = f.categorie
      fusionne.categorieIds = [f.categorie]
      nouvelleCategorie.set(f.garder, f.categorie)
    }
    modifier('produits', fusionne)
    res.fusions++
    res.produitsAbsorbes += absorbes.length
  }

  // 2. Changements de rayon seuls
  for (const r of plan.rayons) {
    const p = produits.get(r.id)
    if (!vivant(p) || !memeNom(String(p!.nom ?? ''), r.nom)) {
      res.ignores.push({ nom: r.nom, raison: 'produit supprimé ou renommé depuis le calcul du plan' })
      continue
    }
    if (p!.categorie === r.categorie) continue
    modifier('produits', { ...p, categorie: r.categorie, categorieIds: [r.categorie] })
    nouvelleCategorie.set(r.id, r.categorie)
    res.rayons++
  }

  // 3. Produits d'essai à supprimer
  for (const id of plan.supprimer) {
    const p = produits.get(id)
    if (!vivant(p)) continue
    modifier('produits', { ...p, ...softDeleteFields() })
    res.supprimes++
  }

  // 4. Réattacher tout ce qui pointe vers un exemplaire absorbé
  const avant = new Map<string, number>()
  const apres = new Map<string, number>()
  for (const i of await database.table('recettesIngredients').toArray() as Ligne[]) {
    const cible = vers.get(i.produit as string)
    if (cible) { modifier('recettesIngredients', { ...i, produit: cible }); res.ingredients++ }
    if (i.deletedAt) continue
    const ca = `${i.recette}|${i.produit}`, cb = `${i.recette}|${cible ?? i.produit}`
    avant.set(ca, (avant.get(ca) ?? 0) + 1)
    apres.set(cb, (apres.get(cb) ?? 0) + 1)
  }
  const recettesEnDouble = (m: Map<string, number>) =>
    new Set([...m.entries()].filter(([, n]) => n > 1).map(([cle]) => cle.split('|')[0]))
  const dejaAvant = recettesEnDouble(avant)
  const nomsRecettes = new Map((await database.table('recettes').toArray() as Ligne[])
    .filter(r => !r.deletedAt).map(r => [r.id as string, String(r.nom ?? '')]))
  res.recettesAvecProduitEnDouble = [...recettesEnDouble(apres)]
    .filter(id => !dejaAvant.has(id))
    .map(id => nomsRecettes.get(id))
    .filter((n): n is string => !!n)
    .sort()
  for (const c of await database.table('coursesItems').toArray() as Ligne[]) {
    const cible = vers.get(c.produit as string) ?? (c.produit as string)
    const cat = nouvelleCategorie.get(cible)
    const change = cible !== c.produit || (!!cat && c.categorieProduitId !== cat && !c.coche)
    if (!change) continue
    modifier('coursesItems', { ...c, produit: cible, ...(cat && !c.coche ? { categorieProduitId: cat } : {}) })
    if (cible !== c.produit) res.courses++
  }
  const imbriques: [string, string[]][] = [
    ['sessionsPreparation', ['produitId']],
    ['activitesProgramme', ['produitId']],
    ['evenementsDetails', ['produitId']],
    ['importsRecettesIA', ['produitMatchId']],
  ]
  for (const [table, cles] of imbriques) {
    if (!existe(table)) continue
    for (const ligne of await database.table(table).toArray() as Ligne[]) {
      const { valeur, n } = remplacerProfond(ligne, new Set(cles), vers)
      if (n) { modifier(table, valeur as Ligne); res.autresLiens += n }
    }
  }

  if (options.simulation) return res

  // 5. Écriture : une transaction, synchronisation suspendue, puis envoi par paquets
  const tables = [...modifies.keys()]
  options.suspendreSync?.(true)
  try {
    await database.transaction('rw', tables.map(t => database.table(t)), async () => {
      for (const t of tables) await database.table(t).bulkPut([...modifies.get(t)!.values()])
    })
  } finally {
    options.suspendreSync?.(false)
  }
  if (options.envoyer) {
    for (const t of tables) {
      const lignes = [...modifies.get(t)!.values()]
      for (let i = 0; i < lignes.length; i += 10) {
        await Promise.all(lignes.slice(i, i + 10).map(l =>
          options.envoyer!(t, l).catch(() => { res.envoisEchoues++ })))
      }
    }
  }
  return res
}
