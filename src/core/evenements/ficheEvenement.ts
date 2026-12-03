/**
 * FAMILY OS — Événements de l'Agenda (prototype « Notre vie de famille »)
 *
 * Où sont rangées les données (décisions de l'audit) :
 *   - l'événement : table evenements (categorie, dateFin, heure, lieu, photo,
 *     cadrage, discret, budget, notes, modulesActifs) ;
 *   - Checklist : liste centrale des tâches (taches.evenementAssocie), sans copie ;
 *   - Courses : vraie liste de courses (coursesItems.evenementId), via CoursesService ;
 *   - Valises, À préparer, Invités, Idées, Programme, Budget : table elementsEvenement.
 * Toute suppression est douce (corbeille) et peut être annulée.
 */
import { SANS_PHOTO } from '../photos/photoEvenement'
import { choisirPhoto, themeActuel } from '../photos/bibliotheque'
import { db } from '../db/database'
import { newEntity, softDeleteFields, withUpdate } from '../db/helpers'
import { memeNom } from '../produits/nomsProduits'
import { CoursesService } from '../../modules/cuisine/services/CoursesService'
import { evenementService } from '../../modules/famille/services/evenementService'
import { CATEGORIES_EVENEMENT, categorieEvenement } from '../../shared/utils/categoriesEvenement'
import { jourISO } from '../agenda/agendaItems'
import type {
  CategorieEvenement, CoursesItem, ElementEvenement, Evenement, ModuleEvenement, Tache, TypeElementEvenement,
} from '../../shared/types'

// ─── Dates ───────────────────────────────────────────────────────────────────

export function debutISO(e: Pick<Evenement, 'dateDebut'>): string { return jourISO(new Date(e.dateDebut)) }
export function finISO(e: Pick<Evenement, 'dateDebut' | 'dateFin'>): string {
  const d = debutISO(e), f = e.dateFin ? jourISO(new Date(e.dateFin)) : d
  return f >= d ? f : d
}
function ecart(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((new Date(y1, m1 - 1, d1).getTime() - new Date(y2, m2 - 1, d2).getTime()) / 86400000)
}
/** « Terminé », « En cours », « Demain », « Dans N jours » (pour un début et une fin AAAA-MM-JJ). */
export function delai(debut: string, fin: string, aujourdhui = jourISO(new Date())): string {
  if (fin < aujourdhui) return 'Terminé'
  const n = ecart(debut, aujourdhui)
  if (n <= 0) return 'En cours'
  return n === 1 ? 'Demain' : `Dans ${n} jours`
}

// ─── Création et modules ─────────────────────────────────────────────────────

const TYPE_PAR_CATEGORIE: Partial<Record<CategorieEvenement, Evenement['type']>> = {
  rdv: 'rendez_vous', anniv: 'anniversaire',
  // Une ancienne version de l'app qui ne connaît pas ces catégories les affiche en Rendez-vous
  sante: 'rendez_vous', admin: 'rendez_vous', travail: 'rendez_vous',
}

/** Photo de la bibliothèque pour ce thème (attribution à la création seulement) ; aucune pour un thème sans photo. */
export async function photoAutomatique(theme: string): Promise<string | undefined> {
  return choisirPhoto(theme, await db.evenements.toArray())
}

/** Crée un événement avec les modules de sa catégorie (comme le prototype). */
export async function creerEvenement(d: {
  titre: string; categorie: CategorieEvenement; debut: string; fin?: string; lieu?: string; heure?: string; participants?: string[]
  /** Thème photo deviné de la saisie ; sinon celui de la catégorie */
  theme?: string
  /** Photo choisie ; `null` = sans couverture ; absente = choisie automatiquement dans la bibliothèque */
  photoId?: string | null
  photoCadrage?: { x: number; y: number }
}): Promise<string> {
  const theme = themeActuel(d.theme) ?? CATEGORIES_EVENEMENT[d.categorie].theme
  // « Sans couverture » choisi : SANS_PHOTO ; aucune photo pour ce thème : rien (l'icône s'affiche)
  const photoId = d.photoId === null ? SANS_PHOTO : d.photoId ?? await photoAutomatique(theme)
  return evenementService.create({
    theme: theme || undefined, photoId, photoCadrage: d.photoCadrage,
    titre: d.titre.trim(), type: TYPE_PAR_CATEGORIE[d.categorie] ?? 'evenement', categorie: d.categorie,
    dateDebut: `${d.debut}T${d.heure || '00:00'}`, dateFin: d.fin && d.fin > d.debut ? `${d.fin}T00:00` : undefined,
    journeeEntiere: !d.heure, heureDebut: d.heure || undefined, lieu: d.lieu?.trim() || undefined, recurrence: false,
    personnesAssociees: d.participants ?? [], contexteMedical: false,
    modulesActifs: [...CATEGORIES_EVENEMENT[d.categorie].modulesParDefaut],
  })
}

export function modulesDe(e: Pick<Evenement, 'modulesActifs'>): ModuleEvenement[] { return e.modulesActifs ?? [] }

export async function basculerModule(e: Evenement, module: ModuleEvenement): Promise<void> {
  const actifs = modulesDe(e)
  // Retirer un module ne supprime pas ses éléments : ils réapparaissent si on le remet
  await evenementService.update(e.id, {
    modulesActifs: actifs.includes(module) ? actifs.filter(m => m !== module) : [...actifs, module],
  })
}

// ─── Lecture de tout ce qui appartient à un événement ────────────────────────

export interface ContenuEvenement {
  taches: Tache[]
  courses: (CoursesItem & { libelle: string })[]
  elements: ElementEvenement[]
}

/**
 * `occurrence` (série, étape 7) : seulement les préparatifs de cette occurrence,
 * plus les anciens préparatifs sans occurrence (communs à toute la série).
 */
export async function contenuEvenement(evenementId: string, occurrence?: string): Promise<ContenuEvenement> {
  const [taches, items, elements] = await Promise.all([
    db.taches.filter(t => t.evenementAssocie === evenementId && !t.archive && !t.deletedAt
      && (!occurrence || !t.occurrence || t.occurrence === occurrence)).toArray(),
    db.coursesItems.where('evenementId').equals(evenementId).filter(i => !i.deletedAt && !i.archive).toArray(),
    db.elementsEvenement.where('evenementId').equals(evenementId).filter(x => !x.deletedAt && !x.archive).toArray(),
  ])
  const produits = await db.produits.bulkGet(items.map(i => i.produit).filter(Boolean))
  const noms = new Map(produits.filter(Boolean).map(p => [p!.id, p!.nom]))
  return {
    taches: taches.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    courses: items.map(i => ({ ...i, libelle: i.nom || noms.get(i.produit) || 'Article' }))
      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    elements: elements.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
  }
}

export const elementsDuType = (c: ContenuEvenement, type: TypeElementEvenement) => c.elements.filter(x => x.type === type)

/**
 * Espaces montrés sur la fiche (étape 10) : ceux activés, plus tout espace qui
 * contient déjà quelque chose. Aucun préparatif, achat ou élément ne reste
 * invisible parce que son espace n'a jamais été activé (anciens événements,
 * tâches reliées depuis À faire). Rien n'est écrit.
 */
export function modulesAffiches(e: Pick<Evenement, 'modulesActifs'>, c: ContenuEvenement | undefined): ModuleEvenement[] {
  const l = [...modulesDe(e)]
  if (!c) return l
  const ajouter = (m: ModuleEvenement, n: number) => { if (n && !l.includes(m)) l.push(m) }
  ajouter('checklist', c.taches.length)
  ajouter('courses', c.courses.length)
  for (const x of c.elements) ajouter(x.type as ModuleEvenement, 1)
  return l
}

/**
 * Progression : éléments de Checklist, Valises et Courses (cochés), plus
 * À préparer (étape « Emporté »). Pourcentage arrondi.
 */
export function progression(c: ContenuEvenement, modules: ModuleEvenement[]): { faits: number; total: number; pourcent: number } {
  let faits = 0, total = 0
  if (modules.includes('checklist')) for (const t of c.taches) { total++; if (t.statut === 'fait') faits++ }
  if (modules.includes('courses')) for (const i of c.courses) { total++; if (i.coche) faits++ }
  if (modules.includes('valises')) for (const x of elementsDuType(c, 'valises')) { total++; if (x.done) faits++ }
  if (modules.includes('prep')) for (const x of elementsDuType(c, 'prep')) { total++; if ((x.st ?? 0) === 2) faits++ }
  return { faits, total, pourcent: total ? Math.round((faits / total) * 100) : 0 }
}

export function euros(n: number): string {
  return `${(Math.round((n || 0) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`
}

/** Résumé d'un module, sous son nom dans la fiche (textes du prototype). */
export function resume(module: ModuleEvenement, c: ContenuEvenement, e: Pick<Evenement, 'budget'>): string {
  const pl = (n: number, s: string) => `${n} ${s}${n > 1 ? 's' : ''}`
  switch (module) {
    case 'checklist': { const n = c.taches.length, l = c.taches.filter(t => t.statut !== 'fait').length
      return n ? (l ? `${pl(l, 'tâche')} restante${l > 1 ? 's' : ''}` : 'Tout est fait') : 'Aucune tâche' }
    case 'valises': { const it = elementsDuType(c, 'valises'); return it.length ? `${it.filter(x => x.done).length} / ${it.length} affaires` : 'Valises vides' }
    case 'prep': { const it = elementsDuType(c, 'prep'), r = it.filter(x => (x.st ?? 0) === 0).length
      return it.length ? (r ? `${r} à préparer` : 'Tout est prêt') : 'Rien pour l’instant' }
    case 'courses': { const r = c.courses.filter(i => !i.coche).length; return c.courses.length ? `${pl(r, 'article')} à acheter` : 'Liste vide' }
    case 'invites': { const it = elementsDuType(c, 'invites'), n = it.filter(x => (x.st ?? 0) === 1).reduce((s, x) => s + (x.nb || 1), 0)
      return it.length ? pl(n, 'confirmé') : 'Aucun invité' }
    case 'idees': { const n = elementsDuType(c, 'idees').length; return n ? pl(n, 'inspiration') : 'Aucune idée' }
    case 'programme': { const n = elementsDuType(c, 'programme').length; return n ? pl(n, 'étape') : 'À construire' }
    case 'budget': { const it = elementsDuType(c, 'budget'), s = it.reduce((a, x) => a + (x.price || 0), 0)
      return e.budget ? `${euros(s)} / ${euros(e.budget)}` : (it.length ? `${euros(s)} prévus` : 'Pas de budget') }
  }
}

// ─── Checklist (liste centrale des tâches) ───────────────────────────────────

export async function ajouterTache(evenementId: string, titre: string, date?: string, relatif?: number, occurrence?: string): Promise<string> {
  const tache = newEntity<Tache>({
    titre: titre.trim(), statut: 'a_faire', moduleOrigine: 'famille', recurrence: false, archive: false,
    evenementAssocie: evenementId, origineType: 'evenement',
    ...(date ? { dateEcheance: new Date(`${date}T00:00:00`) } : {}),
    // Étape 6 : « J-n » avant l'événement (la date ci-dessus est déjà calculée)
    ...(typeof relatif === 'number' ? { echeanceRelative: relatif } : {}),
    // Étape 7 : préparatif d'une seule occurrence d'une série (date prévue)
    ...(occurrence ? { occurrence } : {}),
  })
  await db.taches.add(tache)
  return tache.id
}

// ─── Courses (vraie liste) ───────────────────────────────────────────────────

/** « lait 2 L » → produit « lait », quantité « 2 L » (comme le prototype). */
export function separerQuantite(saisie: string): { nom: string; qty?: string } {
  const m = saisie.trim().match(/^(.*?)[\s,]+(\d+(?:[.,]\d+)?\s?(?:kg|g|l|L|ml|cl|x)?)$/)
  return m && m[1].trim() ? { nom: m[1].trim(), qty: m[2] } : { nom: saisie.trim() }
}

export async function ajouterCourse(evenementId: string, saisie: string): Promise<string> {
  return (await ajouterAchat(saisie, { evenementId })).id
}

/**
 * Ajout rapide (refonte Agenda v2) : un achat dans la liste générale, ou dans
 * celle d'un événement. `activerLe` (AAAA-MM-JJ) marque un achat prévu pour plus
 * tard. `nouveau` est faux si l'article était déjà dans la liste (rien n'est
 * alors créé, et rien ne doit être annulé).
 */
export async function ajouterAchat(saisie: string, o: { evenementId?: string; activerLe?: string } = {}): Promise<{ id: string; nouveau: boolean }> {
  const deja = new Set((await db.coursesItems.filter(i => !i.archive && !i.deletedAt && i.evenementId === o.evenementId).toArray()).map(i => i.id))
  const id = await ajouterCourseBrute(o.evenementId, saisie)
  const nouveau = !deja.has(id)
  if (nouveau && o.activerLe) await db.coursesItems.update(id, withUpdate({ activerLe: o.activerLe }) as Partial<CoursesItem>)
  return { id, nouveau }
}

async function ajouterCourseBrute(evenementId: string | undefined, saisie: string): Promise<string> {
  const { nom, qty } = separerQuantite(saisie)
  const q = qty?.match(/^(\d+(?:[.,]\d+)?)\s?(.*)$/)
  const quantite = q ? parseFloat(q[1].replace(',', '.')) : undefined
  const unite = q?.[2] || undefined
  const produit = await db.produits.filter(p => !p.deletedAt && !!p.nom && memeNom(p.nom, nom)).first()
  return CoursesService.addItem(produit
    ? { produitId: produit.id, evenementId, quantite, unite: unite ?? produit.unite, categorieProduitId: produit.categorie || undefined }
    : { nom, evenementId, quantite, unite })
}

// ─── Éléments des autres modules ─────────────────────────────────────────────

export async function ajouterElement(evenementId: string, type: TypeElementEvenement, d: Partial<ElementEvenement> & { texte: string }): Promise<string> {
  const base: Partial<ElementEvenement> = type === 'prep' || type === 'invites' ? { st: 0 } : type === 'budget' ? {} : { done: false }
  const x = newEntity<ElementEvenement>({ ...base, ...(type === 'invites' ? { nb: 1 } : {}), ...d, texte: d.texte.trim(), evenementId, type })
  await db.elementsEvenement.add(x)
  return x.id
}
export async function modifierElement(id: string, patch: Partial<ElementEvenement>): Promise<void> {
  await db.elementsEvenement.update(id, withUpdate(patch))
}
/** Étape suivante : à préparer → prêt → emporté, ou en attente → confirmé → décliné. */
export async function etapeSuivante(x: ElementEvenement): Promise<void> {
  await modifierElement(x.id, { st: ((x.st ?? 0) + 1) % 3 })
}

/** Va à la corbeille ; renvoie de quoi annuler pendant 4 secondes. */
export async function supprimer(table: 'taches' | 'coursesItems' | 'elementsEvenement', id: string): Promise<() => Promise<void>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = db.table(table) as any
  await t.update(id, withUpdate(softDeleteFields()))
  return async () => { await t.update(id, { ...withUpdate({ archive: false }), deletedAt: undefined }) }
}

// ─── Valises ─────────────────────────────────────────────────────────────────

export const LISTES_DE_BASE: Record<string, { titre: string; adulte: string[]; enfant: string[]; commun: string[] }> = {
  weekend: { titre: 'Week-end',
    adulte: ['Tenues de jour', 'Pyjama', 'Sous-vêtements', 'Chaussures', 'Trousse de toilette', 'Chargeur'],
    enfant: ['Pyjama', 'Sous-vêtements', 'Chaussettes', 'Tenues de jour', 'Tenue de rechange', 'Manteau, bonnet, gants', 'Chaussons', 'Doudou', 'Brosse à dents'],
    commun: ['Tapis de prière', 'Trousse à pharmacie', 'Veilleuse', 'Goûters et eau', 'Jeux pour la voiture', 'Sac à linge sale'] },
  fete: { titre: 'Mariage ou soirée',
    adulte: ['Tenue de soirée', 'Chaussures de soirée', 'Bijoux et accessoires', 'Tenue de rechange'],
    enfant: ['Tenue de fête', 'Chaussures de fête', 'Barrettes ou gel', 'Tenue de rechange'],
    commun: ['Cadeau', 'Mouchoirs', 'Lingettes'] },
  vacances: { titre: 'Vacances',
    adulte: ['Tenues pour 5 jours', 'Pyjamas', 'Sous-vêtements', 'Chaussures', 'Trousse de toilette', 'Médicaments', 'Chargeur'],
    enfant: ['Tenues pour 5 jours', 'Pyjamas', 'Sous-vêtements', 'Chaussettes', 'Doudou', 'Livres', 'Brosse à dents', 'Crème'],
    commun: ['Tapis de prière', 'Trousse à pharmacie', 'Veilleuse', 'Multiprise', 'Sacs plastiques'] },
}

export interface Personne { nom: string; enfant: boolean }
/** Les membres de la famille (table membres), puis « Commun ». */
export async function personnes(): Promise<Personne[]> {
  const m = await db.membres.filter(x => x.actif && !x.deletedAt).toArray()
  return [...m.map(x => ({ nom: x.prenom, enfant: x.role === 'enfant' })), { nom: 'Commun', enfant: false }]
}

/** Importe une liste de base, sans doublon. Renvoie le nombre d'affaires ajoutées. */
export async function importerListe(evenementId: string, cle: string, pour?: string): Promise<number> {
  const L = LISTES_DE_BASE[cle], gens = await personnes()
  const cibles = pour ? gens.filter(p => p.nom === pour) : gens
  const existants = await db.elementsEvenement.where('evenementId').equals(evenementId)
    .filter(x => x.type === 'valises' && !x.deletedAt).toArray()
  let n = 0
  for (const p of cibles) {
    const liste = p.nom === 'Commun' ? L.commun : p.enfant ? L.enfant : L.adulte
    const deja = new Set(existants.filter(x => (x.who || 'Commun') === p.nom).map(x => x.texte.toLowerCase()))
    for (const t of liste) if (!deja.has(t.toLowerCase())) { await ajouterElement(evenementId, 'valises', { texte: t, who: p.nom }); n++ }
  }
  return n
}

/** Copie la valise d'une personne vers une autre, sans doublon. */
export async function copierValise(evenementId: string, de: string, vers: string): Promise<number> {
  const its = await db.elementsEvenement.where('evenementId').equals(evenementId).filter(x => x.type === 'valises' && !x.deletedAt).toArray()
  const deja = new Set(its.filter(x => x.who === vers).map(x => x.texte.toLowerCase()))
  let n = 0
  for (const x of its.filter(x => x.who === de)) if (!deja.has(x.texte.toLowerCase())) { await ajouterElement(evenementId, 'valises', { texte: x.texte, who: vers }); n++ }
  return n
}

// ─── Idée → tâche ────────────────────────────────────────────────────────────

export async function ideeEnTache(e: Evenement, idee: ElementEvenement, occurrence?: string): Promise<void> {
  if (!modulesDe(e).includes('checklist')) await evenementService.update(e.id, { modulesActifs: [...modulesDe(e), 'checklist'] })
  await ajouterTache(e.id, idee.texte, undefined, undefined, occurrence)
}

// ─── Suppression d'un événement (corbeille, annulable) ───────────────────────

export async function supprimerEvenement(evenementId: string): Promise<() => Promise<void>> {
  const avant = await contenuEvenement(evenementId)
  await evenementService.delete(evenementId)   // événement à la corbeille, tâches archivées
  const retirees = avant.courses.filter(c => !c.coche)
  for (const c of retirees) await db.coursesItems.update(c.id, withUpdate(softDeleteFields()) as Partial<CoursesItem>)
  return async () => {
    await db.evenements.update(evenementId, { ...withUpdate({ archive: false }), deletedAt: undefined })
    for (const t of avant.taches) await db.taches.update(t.id, withUpdate({ archive: false }))
    for (const c of retirees) await db.coursesItems.update(c.id, { ...withUpdate({ archive: false }), deletedAt: undefined })
  }
}

export { categorieEvenement }
