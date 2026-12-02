/** Tient à jour, pour toute l'app, les vacances et fériés lus depuis l'Agenda. */
import { liveQuery } from 'dexie'
import { db } from '../db/database'
import { definirPeriodesAgenda } from '../../shared/utils/calendrierScolaire'
import { estPeriodeScolaire } from './calendrierScolaireAgenda'
import { jourISO } from './agendaItems'

let installe = false
export function suivreCalendrierScolaire() {
  if (installe) return
  installe = true
  liveQuery(() => db.evenements.filter(e => estPeriodeScolaire(e.id) && !e.deletedAt).toArray()).subscribe({
    next: evts => definirPeriodesAgenda(evts.map(e => ({
      debut: jourISO(new Date(e.dateDebut)), fin: jourISO(new Date(e.dateFin ?? e.dateDebut)),
      label: e.titre.replace(/^Férié : /, ''), ferie: e.id.startsWith('ferie-'),
    }))),
    error: () => definirPeriodesAgenda(null),
  })
}
