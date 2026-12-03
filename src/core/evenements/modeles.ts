/**
 * Modèles et duplication (refonte Agenda v2, étape 7).
 *
 * Un modèle est un événement marqué `estModele`, rangé (`archive`) avec ses
 * préparatifs et ses éléments : il n'apparaît nulle part ailleurs, pas même
 * dans une ancienne version de l'appli. Aucune table nouvelle.
 *
 * Copier = nouvel événement, nouvelles tâches non cochées, éléments remis à
 * zéro (rien n'est partagé). Les courses ne sont pas reprises : elles iraient
 * tout de suite dans la liste de courses de Cuisine.
 */
import type { ElementEvenement, Evenement, Tache } from '../../shared/types'
import { db } from '../db/database'
import { newEntity } from '../db/helpers'
import { evenementService } from '../../modules/famille/services/evenementService'
import { ajouterJours, depuisISO, jourISO } from '../agenda/agendaItems'
import { dateRelative } from './echeances'

const ecart = (de: string, a: string) => Math.round((depuisISO(a).getTime() - depuisISO(de).getTime()) / 864e5)

export interface ContenuModele { taches: Tache[]; elements: ElementEvenement[] }

/** Ce qui sera repris (préparatifs d'une occurrence pour une série). */
export async function contenuACopier(source: Evenement, occurrence?: string): Promise<ContenuModele> {
  const garder = (x: { deletedAt?: unknown; archive?: unknown }) => !x.deletedAt && (source.estModele || !x.archive)
  const [taches, elements] = await Promise.all([
    db.taches.filter(t => t.evenementAssocie === source.id && garder(t) && (!occurrence || !t.occurrence || t.occurrence === occurrence)).toArray(),
    db.elementsEvenement.where('evenementId').equals(source.id).filter(garder).toArray(),
  ])
  const parDate = <T extends { createdAt: Date }>(l: T[]) => l.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
  return { taches: parDate(taches), elements: parDate(elements) }
}

/**
 * Copie `source` : en modèle (`modele: true`), ou en événement le `debut`.
 * `affichee` : date de l'occurrence copiée (série), sinon le début de la source.
 * Renvoie l'identifiant créé.
 */
export async function copierEvenement(source: Evenement, o: { titre?: string; debut?: string; modele?: boolean; occurrence?: string; affichee?: string }): Promise<string> {
  const debutSource = o.affichee ?? jourISO(new Date(source.dateDebut))
  const debut = o.modele ? debutSource : o.debut!
  const n = ecart(debutSource, debut)
  const duree = source.dateFin ? ecart(jourISO(new Date(source.dateDebut)), jourISO(new Date(source.dateFin))) : 0
  const heure = source.journeeEntiere ? '' : (source.heureDebut ?? '')
  const id = await evenementService.create({
    titre: (o.titre ?? source.titre).trim(), type: source.type, categorie: source.categorie, couleur: source.couleur, description: source.description,
    dateDebut: `${debut}T${heure || '00:00'}`, dateFin: duree ? `${ajouterJours(debut, duree)}T00:00` : '', journeeEntiere: !heure,
    heureDebut: heure || undefined, heureFin: source.heureFin, lieu: source.lieu, recurrence: false, notes: source.notes,
    personnesAssociees: source.personnesAssociees ?? [], contexteMedical: source.contexteMedical ?? false, modulesActifs: source.modulesActifs,
    photoId: source.photoId, theme: source.theme, photoCadrage: source.photoCadrage,
    ...(o.modele ? { estModele: true } : source.estModele ? { modeleSource: source.id } : {}),
  } as Parameters<typeof evenementService.create>[0])
  if (source.budget) await evenementService.update(id, { budget: source.budget })

  const { taches, elements } = await contenuACopier(source, o.occurrence)
  const archive = !!o.modele
  // Un instant d'écart entre chaque copie : l'ordre d'origine est gardé (tri par date de création)
  const t0 = Date.now()
  const dans = <T extends { createdAt: Date; updatedAt: Date }>(x: T, i: number): T => ({ ...x, createdAt: new Date(t0 + i), updatedAt: new Date(t0 + i) })
  await db.taches.bulkAdd(taches.map((t, i) => {
    const due = t.dateEcheance ? jourISO(new Date(t.dateEcheance)) : undefined
    // Dans un modèle, une échéance avant l'événement devient « J-n » : elle suivra la date choisie
    const rel = typeof t.echeanceRelative === 'number' ? t.echeanceRelative : (o.modele && due && due <= debutSource ? ecart(due, debutSource) : undefined)
    const date = rel !== undefined ? dateRelative(debut, rel) : due ? ajouterJours(due, n) : undefined
    return dans(newEntity<Tache>({
      titre: t.titre, statut: 'a_faire', moduleOrigine: t.moduleOrigine ?? 'famille', recurrence: false, archive,
      evenementAssocie: id, origineType: 'evenement',
      ...(date ? { dateEcheance: new Date(`${date}T00:00:00`) } : {}), ...(rel !== undefined ? { echeanceRelative: rel } : {}),
    }), i)
  }))
  await db.elementsEvenement.bulkAdd(elements.map((x, i) => {
    const { id: _id, createdAt: _c, updatedAt: _u, deletedAt: _d, ...reste } = x as ElementEvenement & { deletedAt?: unknown }
    return dans(newEntity<ElementEvenement>({
      ...reste, evenementId: id, archive,
      ...(x.date ? { date: ajouterJours(x.date, n) } : {}),
      // Remis à zéro : rien n'est préparé, confirmé, payé ni rangé dans la nouvelle copie
      ...(x.st !== undefined ? { st: 0 } : {}), ...(x.done !== undefined ? { done: false } : {}),
    }), i)
  }))
  return id
}

/** Modèles enregistrés, du plus récent au plus ancien. */
export async function listerModeles(): Promise<Evenement[]> {
  const l = await db.evenements.filter(e => !!e.estModele && !e.deletedAt).toArray()
  return l.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
}
