/**
 * FAMILY OS — Vacances, jours fériés et sorties du mercredi dans l'Agenda
 * (« Ma semaine », étape 1). Importés UNE seule fois comme événements, avec des
 * identifiants stables : deux appareils n'en créent pas deux copies, et un
 * événement supprimé ou modifié n'est jamais recréé ni réécrit.
 *
 * Dates : zone A (Lyon) 2026-2027, arrêté du 22 octobre 2025 (JO du 23 octobre 2025),
 * vérifiées le 02/12/2026. Le pont de l'Ascension est le seul vendredi 7 mai 2027.
 * La rentrée 2027 n'est pas encore publiée : l'été s'arrête au 31 août en attendant.
 */
import { db } from '../db/database'
import { newEntity } from '../db/helpers'
import type { Evenement } from '../../shared/types'
import type { RegleRecurrence } from '../../shared/types/entities'

export const VACANCES: { id: string; titre: string; debut: string; fin: string }[] = [
  { id: 'vacances-2026-toussaint', titre: 'Vacances de la Toussaint', debut: '2026-10-17', fin: '2026-11-02' },
  { id: 'vacances-2026-noel', titre: 'Vacances de Noël', debut: '2026-12-19', fin: '2027-01-04' },
  { id: 'vacances-2027-hiver', titre: 'Vacances d’hiver', debut: '2027-02-13', fin: '2027-03-01' },
  { id: 'vacances-2027-printemps', titre: 'Vacances de printemps', debut: '2027-04-10', fin: '2027-04-26' },
  { id: 'vacances-2027-pont-ascension', titre: 'Pont de l’Ascension', debut: '2027-05-07', fin: '2027-05-07' },
  { id: 'vacances-2027-ete', titre: 'Vacances d’été', debut: '2027-07-03', fin: '2027-08-31' },
]

export const FERIES: { id: string; titre: string; date: string }[] = [
  { id: 'ferie-2026-11-01', titre: 'Toussaint', date: '2026-11-01' },
  { id: 'ferie-2026-11-11', titre: 'Armistice', date: '2026-11-11' },
  { id: 'ferie-2026-12-25', titre: 'Noël', date: '2026-12-25' },
  { id: 'ferie-2027-01-01', titre: 'Jour de l’an', date: '2027-01-01' },
  { id: 'ferie-2027-03-29', titre: 'Lundi de Pâques', date: '2027-03-29' },
  { id: 'ferie-2027-05-01', titre: 'Fête du Travail', date: '2027-05-01' },
  { id: 'ferie-2027-05-06', titre: 'Ascension', date: '2027-05-06' },
  { id: 'ferie-2027-05-08', titre: 'Victoire 1945', date: '2027-05-08' },
  { id: 'ferie-2027-05-17', titre: 'Lundi de Pentecôte', date: '2027-05-17' },
  { id: 'ferie-2027-07-14', titre: 'Fête nationale', date: '2027-07-14' },
  { id: 'ferie-2027-08-15', titre: 'Assomption', date: '2027-08-15' },
]

/** Le rendez-vous du mercredi, selon sa place dans le mois (textes du prototype). Le 5e reste libre. */
export const SORTIES_MERCREDI: { id: string; rang: 1 | 2 | 3 | 4; icone: string; titre: string; texte: string }[] = [
  { id: 'sortie-mercredi-1', rang: 1, icone: 'film', titre: 'Mini-séance au cinéma Pathé', texte: 'Un dessin animé court, pop-corn à partager.' },
  { id: 'sortie-mercredi-2', rang: 2, icone: 'leaf', titre: 'Nature et animaux', texte: 'Parc de la Tête d’Or (zoo gratuit), ferme pédagogique ou forêt.' },
  { id: 'sortie-mercredi-3', rang: 3, icone: 'book', titre: 'Médiathèque', texte: 'Rendre les livres, en choisir de nouveaux, l’heure du conte si elle a lieu.' },
  { id: 'sortie-mercredi-4', rang: 4, icone: 'palette', titre: 'Découverte', texte: 'Musée des Confluences, piscine, atelier créatif ou marché.' },
]

export const estPeriodeScolaire = (id: string) => id.startsWith('vacances-') || id.startsWith('ferie-')
export const estSortieDuMois = (id: string) => id.startsWith('sortie-mercredi-')

const D = (s: string, h = '00:00') => new Date(`${s}T${h}:00`)

export function evenementsScolaires(): Evenement[] {
  const base = { recurrence: false, contexteMedical: false, archive: false, moduleOrigine: 'famille' as const }
  const v = VACANCES.map(x => ({
    ...newEntity<Evenement>({ ...base, titre: x.titre, type: 'evenement', categorie: 'ecole', discret: true,
      dateDebut: D(x.debut), dateFin: x.fin !== x.debut ? D(x.fin) : undefined, journeeEntiere: true }), id: x.id,
  }))
  const f = FERIES.map(x => ({
    ...newEntity<Evenement>({ ...base, titre: `Férié : ${x.titre}`, type: 'evenement', categorie: 'ecole', discret: true,
      dateDebut: D(x.date), journeeEntiere: true }), id: x.id,
  }))
  const s = SORTIES_MERCREDI.map(x => {
    const regle: RegleRecurrence = { frequence: 'mensuelle', intervalle: 1, typeMensuel: 'positionSemaine', positionSemaine: x.rang, jourDeSemaine: 3, dateDebutRecurrence: '2026-09-01' }
    return {
      ...newEntity<Evenement>({ ...base, titre: x.titre, description: x.texte, type: 'sortie', categorie: 'famille',
        dateDebut: D('2026-09-02', '09:30'), dateFin: D('2026-09-02', '11:30'), heureDebut: '09:30', heureFin: '11:30',
        journeeEntiere: false, recurrence: true, regleRecurrence: regle }),
      id: x.id,
    }
  })
  return [...v, ...f, ...s]
}

/**
 * Ajoute ce qui manque, sans jamais réécrire ni recréer : un événement déjà
 * présent (même supprimé, il reste dans la corbeille) n'est pas touché.
 * À lancer après la première récupération du cloud. Renvoie le nombre ajouté.
 */
export async function assurerCalendrierScolaire(): Promise<number> {
  const tous = evenementsScolaires()
  const existants = await db.evenements.bulkGet(tous.map(e => e.id))
  const manquants = tous.filter((_, i) => !existants[i])
  if (manquants.length) await db.evenements.bulkAdd(manquants)
  return manquants.length
}
