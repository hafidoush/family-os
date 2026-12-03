/**
 * Vue Semaine (refonte Agenda v2, étape 4) : place côte à côte les événements
 * à heure qui se chevauchent. Sans heure de fin, un événement dure 1 h.
 */
import type { ItemAgenda } from './agendaItems'
import { minutes } from '../maSemaine/modeles'

type Avec = Pick<ItemAgenda, 'heure' | 'heureFin'>

/** Événements qui se chevauchent : côte à côte, en colonnes égales. */
export function disposer<T extends Avec>(evs: T[]): { i: T; col: number; nb: number }[] {
  const fin = (i: T) => (i.heureFin && minutes(i.heureFin) > minutes(i.heure!) ? minutes(i.heureFin) : minutes(i.heure!) + 60)
  const tries = [...evs].sort((a, b) => minutes(a.heure!) - minutes(b.heure!) || fin(b) - fin(a))
  const res: { i: T; col: number; nb: number }[] = []
  let groupe: { i: T; col: number; nb: number }[] = [], finGroupe = -1, cols: number[] = []
  const fermer = () => { const nb = Math.max(1, cols.length); groupe.forEach(g => { g.nb = nb }); res.push(...groupe); groupe = []; cols = [] }
  for (const i of tries) {
    const de = minutes(i.heure!)
    if (groupe.length && de >= finGroupe) fermer()
    let col = cols.findIndex(f => f <= de)
    if (col < 0) { col = cols.length; cols.push(fin(i)) } else cols[col] = fin(i)
    groupe.push({ i, col, nb: 1 })
    finGroupe = Math.max(finGroupe, fin(i))
  }
  fermer()
  return res
}
