/**
 * FAMILY OS — Fiche événement (phase 3)
 *
 * Aucune nouvelle table : la fiche RELIE ce qui existe déjà.
 *   - Checklist = les tâches de l'événement (taches.evenementAssocie), dans la
 *     liste centrale : cochées ici, elles le sont dans « À faire », et inversement.
 *   - Courses = les articles de la vraie liste de courses (coursesItems.evenementId),
 *     reliés au produit du catalogue quand il existe (stocks préservés).
 * Seuls Checklist et Courses sont fonctionnels avant le Ramadan ; les autres
 * modules sont prévus mais jamais affichés comme s'ils marchaient.
 */
import { db } from '../db/database'
import { newEntity, softDeleteFields, withUpdate } from '../db/helpers'
import { memeNom } from '../produits/nomsProduits'
import { CoursesService } from '../../modules/cuisine/services/CoursesService'
import { evenementService } from '../../modules/famille/services/evenementService'
import { categorieEvenement } from '../../shared/utils/categoriesEvenement'
import type { CoursesItem, Evenement, ModuleEvenement, Tache } from '../../shared/types'

export interface InfoModule { nom: string; fonctionnel: boolean }

/** Tous les modules prévus. `fonctionnel: false` = architecture prête, jamais affiché. */
export const MODULES_EVENEMENT: Record<ModuleEvenement, InfoModule> = {
  checklist:  { nom: 'Checklist',  fonctionnel: true },
  courses:    { nom: 'Courses',    fonctionnel: true },
  valises:    { nom: 'Valises',    fonctionnel: false },
  a_preparer: { nom: 'À préparer', fonctionnel: false },
  budget:     { nom: 'Budget',     fonctionnel: false },
  invites:    { nom: 'Invités',    fonctionnel: false },
  idees:      { nom: 'Idées',      fonctionnel: false },
}

const fonctionnel = (m: ModuleEvenement) => MODULES_EVENEMENT[m]?.fonctionnel === true

/** Modules activés et fonctionnels, affichés sur la fiche. */
export function modulesAffiches(e: Pick<Evenement, 'modulesActifs'>): ModuleEvenement[] {
  return (e.modulesActifs ?? []).filter(fonctionnel)
}

/** Modules que « + Ajouter un module » peut proposer (fonctionnels, pas encore actifs). */
export function modulesAjoutables(e: Pick<Evenement, 'modulesActifs'>): ModuleEvenement[] {
  const actifs = new Set(e.modulesActifs ?? [])
  return (Object.keys(MODULES_EVENEMENT) as ModuleEvenement[]).filter(m => fonctionnel(m) && !actifs.has(m))
}

/**
 * Rendez-vous léger ou événement complet : un rendez-vous sans photo ni module
 * reste léger (titre, date, heure, lieu, participants).
 */
export function estComplet(e: Pick<Evenement, 'categorie' | 'type' | 'photoId' | 'modulesActifs'>): boolean {
  return categorieEvenement(e) !== 'rdv' || !!e.photoId || modulesAffiches(e).length > 0
}

export async function activerModule(e: Evenement, module: ModuleEvenement): Promise<void> {
  if (!fonctionnel(module)) throw new Error('Ce module n’est pas encore disponible')
  const actifs = new Set(e.modulesActifs ?? [])
  actifs.add(module)
  await evenementService.update(e.id, { modulesActifs: [...actifs] })
}

export async function retirerModule(e: Evenement, module: ModuleEvenement): Promise<void> {
  await evenementService.update(e.id, { modulesActifs: (e.modulesActifs ?? []).filter(m => m !== module) })
}

// ─── Checklist : les tâches de l'événement ───────────────────────────────────

export function tachesDeLEvenement(evenementId: string): Promise<Tache[]> {
  return db.taches.filter(t => t.evenementAssocie === evenementId && !t.archive && !t.deletedAt).toArray()
}

export async function ajouterTacheChecklist(evenementId: string, titre: string, echeance?: Date): Promise<string> {
  const tache = newEntity<Tache>({
    titre: titre.trim(), statut: 'a_faire', moduleOrigine: 'famille', recurrence: false, archive: false,
    evenementAssocie: evenementId, origineType: 'evenement',
    ...(echeance ? { dateEcheance: echeance } : {}),
  })
  await db.taches.add(tache)
  return tache.id
}

// ─── Courses : la vraie liste, articles marqués de l'événement ───────────────

export function coursesDeLEvenement(evenementId: string): Promise<CoursesItem[]> {
  return db.coursesItems.where('evenementId').equals(evenementId).filter(i => !i.deletedAt && !i.archive).toArray()
}

/** Ajoute un article à la liste de courses, relié au produit du catalogue s'il existe (aucun produit créé). */
export async function ajouterCourseEvenement(evenementId: string, nom: string): Promise<string> {
  const propre = nom.trim()
  const produit = await db.produits.filter(p => !p.deletedAt && !!p.nom && memeNom(p.nom, propre)).first()
  return CoursesService.addItem(produit
    ? { produitId: produit.id, evenementId, categorieProduitId: produit.categorie || undefined }
    : { nom: propre, evenementId })
}

// ─── Progression et prochaine action ─────────────────────────────────────────

/** Ne compte que ce qui est actionnable : tâches et courses (pas les idées, invités ou budget). */
export function progression(taches: Pick<Tache, 'statut'>[], courses: Pick<CoursesItem, 'coche'>[]): { faits: number; total: number } {
  return {
    faits: taches.filter(t => t.statut === 'fait').length + courses.filter(c => c.coche).length,
    total: taches.length + courses.length,
  }
}

export function prochaineAction(
  taches: Pick<Tache, 'titre' | 'statut' | 'dateEcheance' | 'createdAt'>[],
  courses: { nom: string; coche: boolean }[],
): string | null {
  const t = taches.filter(x => x.statut !== 'fait')
    .sort((a, b) => (a.dateEcheance ? +new Date(a.dateEcheance) : Infinity) - (b.dateEcheance ? +new Date(b.dateEcheance) : Infinity)
      || +new Date(a.createdAt) - +new Date(b.createdAt))[0]
  if (t) return t.titre
  const c = courses.find(x => !x.coche)
  return c ? `Acheter : ${c.nom}` : null
}

/**
 * Supprime l'événement (corbeille, 30 jours) : ses tâches sont archivées comme
 * avant, et ses articles de courses pas encore achetés vont aussi à la corbeille.
 */
export async function supprimerEvenement(evenementId: string): Promise<void> {
  await evenementService.delete(evenementId)
  const courses = await coursesDeLEvenement(evenementId)
  for (const c of courses.filter(x => !x.coche)) {
    await db.coursesItems.update(c.id, withUpdate(softDeleteFields()) as Partial<CoursesItem>)
  }
}
