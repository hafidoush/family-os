/**
 * « À anticiper » sur l'accueil (refonte Agenda v2, étape 9) : les préparatifs
 * d'événement dont l'échéance tombe dans les prochains jours.
 *
 * Complète « À ne pas oublier » sans le recouvrir : celui-ci garde aujourd'hui
 * et le retard ; « À anticiper » commence demain. Lecture seule, rien n'est écrit.
 */
import type { Evenement, Tache } from '../../shared/types'

/** Combien de jours devant soi (demain compris). */
export const HORIZON_ANTICIPER = 7

export interface Anticipation {
  tache: Tache
  evenement: Evenement
  /** Échéance, AAAA-MM-JJ */
  echeance: string
  /** Date à ouvrir dans la fiche (l'occurrence pour un événement répété) */
  date: string
}

const jour = (d: Date | string | undefined) => {
  if (!d) return undefined
  const x = new Date(d)
  return Number.isNaN(x.getTime()) ? undefined : `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
const plus = (k: string, n: number) => { const d = new Date(`${k}T12:00:00`); d.setDate(d.getDate() + n); return jour(d)! }

export function aAnticiper(taches: Tache[], evenements: Evenement[], aujourdhui: string, horizon = HORIZON_ANTICIPER): Anticipation[] {
  const parId = new Map(evenements.filter(e => !e.deletedAt && !e.archive && !e.estModele).map(e => [e.id, e]))
  const fin = plus(aujourdhui, horizon)
  const liste: Anticipation[] = []
  for (const t of taches) {
    if (t.deletedAt || t.archive || t.statut === 'fait' || !t.evenementAssocie) continue
    const evenement = parId.get(t.evenementAssocie)
    const echeance = jour(t.dateEcheance)
    if (!evenement || !echeance || echeance <= aujourdhui || echeance > fin) continue
    liste.push({ tache: t, evenement, echeance, date: t.occurrence ?? jour(evenement.dateDebut) ?? echeance })
  }
  return liste.sort((a, b) => a.echeance.localeCompare(b.echeance) || +new Date(a.tache.createdAt) - +new Date(b.tache.createdAt))
}

/** « Demain », « Jeudi », puis « Lundi 14 » au-delà de six jours. */
export function quandAnticiper(echeance: string, aujourdhui: string): string {
  const n = Math.round((new Date(`${echeance}T12:00:00`).getTime() - new Date(`${aujourdhui}T12:00:00`).getTime()) / 864e5)
  if (n === 1) return 'Demain'
  const d = new Date(`${echeance}T12:00:00`)
  const nom = d.toLocaleDateString('fr-FR', { weekday: 'long' })
  const texte = n < 7 ? nom : `${nom} ${d.getDate()}`
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}
