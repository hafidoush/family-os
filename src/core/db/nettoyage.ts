/**
 * Étape 6 : nettoyage des doublons existants (validé le 01/12/2026).
 *
 * Tout est calculé sur les données au moment de l'appel. simulation = true ne
 * fait aucune écriture. En application, tout ce qui est retiré va à la corbeille
 * (suppression douce) et les liens sont réattachés : rien n'est effacé.
 *
 * 1. Anniversaires de la famille en plusieurs exemplaires → un par titre
 *    (de préférence celui qui est lié à une tâche ou une réception, sinon le plus ancien).
 * 2. Pièces en plusieurs exemplaires → une par nom (la plus utilisée par les
 *    tâches et les projets) ; tâches et projets réattachés.
 * 3. Tâches de ménage devenues identiques (même titre, même pièce) → une seule
 *    (la plus récemment faite, sinon la plus ancienne).
 * 4. Lignes d'ingrédients strictement identiques dans une recette → une seule.
 * 5. Ingrédients dont la recette n'existe plus (ni vivante, ni dans la corbeille) → corbeille.
 */
import type Dexie from 'dexie'
import { db } from './database'
import { softDeleteFields } from './helpers'
import { normaliserPourFusion } from '../produits/nomsProduits'
import { DUREE_CORBEILLE_JOURS } from './corbeille'

type Ligne = Record<string, unknown>

const NOTES_ANNIVERSAIRES = new Set(['anniversaires_famille_v1', 'anniversaires_famille_v2'])

export interface ResultatNettoyage {
  anniversaires: number
  pieces: number
  tachesReattachees: number
  projetsReattaches: number
  tachesEnDouble: number
  ingredientsEnDouble: number
  recettesConcernees: number
  ingredientsOrphelins: number
  envoisEchoues: number
}

export interface OptionsNettoyage {
  simulation: boolean
  suspendreSync?: (actif: boolean) => void
  envoyer?: (table: string, row: Ligne) => Promise<void>
}

function ms(v: unknown): number {
  if (v instanceof Date) return v.getTime()
  if (typeof v === 'string' || typeof v === 'number') return new Date(v).getTime() || 0
  return 0
}

const vivant = (r: Ligne) => !r.deletedAt
const titreNormalise = (t: unknown) => normaliserPourFusion(String(t ?? '').replace(/[^\p{L}\p{N}& ]/gu, ''))

function grouper<T>(lignes: T[], cle: (l: T) => string): T[][] {
  const g = new Map<string, T[]>()
  for (const l of lignes) {
    const k = cle(l)
    g.set(k, [...(g.get(k) ?? []), l])
  }
  return [...g.values()].filter(v => v.length > 1)
}

export async function nettoyerDoublons(options: OptionsNettoyage, database: Dexie = db): Promise<ResultatNettoyage> {
  const now = new Date()
  const res: ResultatNettoyage = {
    anniversaires: 0, pieces: 0, tachesReattachees: 0, projetsReattaches: 0, tachesEnDouble: 0,
    ingredientsEnDouble: 0, recettesConcernees: 0, ingredientsOrphelins: 0, envoisEchoues: 0,
  }
  const modifies = new Map<string, Map<string, Ligne>>()
  const modifier = (table: string, ligne: Ligne) => {
    if (!modifies.has(table)) modifies.set(table, new Map())
    modifies.get(table)!.set(ligne.id as string, { ...ligne, updatedAt: now })
  }
  const aLaCorbeille = (table: string, ligne: Ligne) => modifier(table, { ...ligne, ...softDeleteFields() })

  const taches = (await database.table('taches').toArray() as Ligne[]).filter(vivant)
  const projets = (await database.table('projetsMaison').toArray() as Ligne[]).filter(vivant)

  // 1. Anniversaires
  const evenements = (await database.table('evenements').toArray() as Ligne[]).filter(vivant)
  const details = new Set((await database.table('evenementsDetails').toArray() as Ligne[]).map(d => String(d.evenementId ?? d.id)))
  const lies = new Set(taches.map(t => t.evenementAssocie).filter(Boolean) as string[])
  const anniversaires = evenements.filter(e => NOTES_ANNIVERSAIRES.has(String(e.notes)))
  for (const groupe of grouper(anniversaires, e => titreNormalise(e.titre))) {
    const garde = [...groupe].sort((a, b) =>
      Number(lies.has(b.id as string) || details.has(b.id as string)) - Number(lies.has(a.id as string) || details.has(a.id as string))
      || ms(a.createdAt) - ms(b.createdAt))[0]
    for (const e of groupe) if (e !== garde) { aLaCorbeille('evenements', e); res.anniversaires++ }
  }

  // 2. Pièces (et réattachement des tâches et projets)
  const pieces = (await database.table('pieces').toArray() as Ligne[]).filter(vivant)
  const usage = new Map<string, number>()
  for (const l of [...taches, ...projets]) {
    const id = l.pieceAssociee as string | undefined
    if (id) usage.set(id, (usage.get(id) ?? 0) + 1)
  }
  const versPiece = new Map<string, string>()
  for (const groupe of grouper(pieces, p => normaliserPourFusion(String(p.nom ?? '')))) {
    const garde = [...groupe].sort((a, b) =>
      (usage.get(b.id as string) ?? 0) - (usage.get(a.id as string) ?? 0) || ms(a.createdAt) - ms(b.createdAt))[0]
    for (const p of groupe) if (p !== garde) { versPiece.set(p.id as string, garde.id as string); aLaCorbeille('pieces', p); res.pieces++ }
  }
  const tachesApres: Ligne[] = taches.map(t => {
    const cible = versPiece.get(t.pieceAssociee as string)
    if (!cible) return t
    const t2: Ligne = { ...t, pieceAssociee: cible }
    modifier('taches', t2)
    res.tachesReattachees++
    return t2
  })
  for (const p of projets) {
    const cible = versPiece.get(p.pieceAssociee as string)
    if (cible) { modifier('projetsMaison', { ...p, pieceAssociee: cible }); res.projetsReattaches++ }
  }

  // 3. Tâches de ménage devenues identiques
  const menage = tachesApres.filter(t => t.moduleOrigine === 'maison')
  for (const groupe of grouper(menage, t => `${normaliserPourFusion(String(t.titre ?? ''))}|${t.pieceAssociee ?? ''}`)) {
    const garde = [...groupe].sort((a, b) => ms(b.completeeLe) - ms(a.completeeLe) || ms(a.createdAt) - ms(b.createdAt))[0]
    for (const t of groupe) if (t !== garde) { aLaCorbeille('taches', t); res.tachesEnDouble++ }
  }

  // 4 et 5. Ingrédients
  const limiteCorbeille = now.getTime() - DUREE_CORBEILLE_JOURS * 24 * 60 * 60 * 1000
  const recettes = new Map((await database.table('recettes').toArray() as Ligne[]).map(r => [r.id as string, r]))
  const ingredients = (await database.table('recettesIngredients').toArray() as Ligne[]).filter(vivant)
  const deRecettesVivantes: Ligne[] = []
  for (const i of ingredients) {
    const r = recettes.get(i.recette as string)
    if (r && vivant(r)) { deRecettesVivantes.push(i); continue }
    const dansLaCorbeille = r && ms(r.deletedAt) >= limiteCorbeille
    if (!dansLaCorbeille) { aLaCorbeille('recettesIngredients', i); res.ingredientsOrphelins++ }
  }
  const recettesTouchees = new Set<string>()
  for (const groupe of grouper(deRecettesVivantes, i =>
    JSON.stringify([i.recette, i.produit, i.quantite ?? null, i.unite ?? null, !!i.optionnel, i.groupe ?? null]))) {
    const [garde] = [...groupe].sort((a, b) => ms(a.createdAt) - ms(b.createdAt))
    for (const i of groupe) if (i !== garde) { aLaCorbeille('recettesIngredients', i); res.ingredientsEnDouble++; recettesTouchees.add(i.recette as string) }
  }
  res.recettesConcernees = recettesTouchees.size

  if (options.simulation) return res

  // Écriture : une transaction, synchronisation suspendue, puis envoi par paquets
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
        await Promise.all(lignes.slice(i, i + 10).map(l => options.envoyer!(t, l).catch(() => { res.envoisEchoues++ })))
      }
    }
  }
  return res
}
