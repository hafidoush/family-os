import { useLiveQuery } from 'dexie-react-hooks'
import { getAgendaItems, type ItemAgenda } from '../../core/agenda/agendaItems'

/** Projection de l'Agenda sur une période, mise à jour en direct quand un module change. */
export function useAgenda(debut: string, fin: string): ItemAgenda[] | undefined {
  return useLiveQuery(() => getAgendaItems(debut, fin), [debut, fin])
}

export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const JOURS_COURTS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/** Lundi de la semaine d'un jour (AAAA-MM-JJ). */
export function lundiDe(iso: string): string {
  const [a, m, j] = iso.split('-').map(Number)
  const d = new Date(a, m - 1, j)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function libelleJour(iso: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string {
  const [a, m, j] = iso.split('-').map(Number)
  return new Date(a, m - 1, j).toLocaleDateString('fr-FR', options)
}
