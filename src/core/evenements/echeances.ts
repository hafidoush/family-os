/**
 * Échéances relatives (refonte Agenda v2, étape 6) : une tâche « J-7 » suit
 * son événement quand il bouge. `dateEcheance` reste calculée et enregistrée,
 * donc À faire ne change pas. Choisir une date à la main retire le « J-n ».
 */
import { db } from '../db/database'
import { withUpdate } from '../db/helpers'
import type { Tache } from '../../shared/types'

/** Choix proposés : J-14, J-7, J-3, J-2, la veille, le jour J. */
export const RELATIFS = [14, 7, 3, 2, 1, 0] as const

export function libelleRelatif(n: number): string {
  return n === 0 ? 'Jour J' : n === 1 ? 'La veille' : `J-${n}`
}

/** Date AAAA-MM-JJ, n jours avant le début. */
export function dateRelative(debut: string, n: number): string {
  const [y, m, d] = debut.split('-').map(Number)
  const x = new Date(y, m - 1, d - n)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

const jour = (d?: Date) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '')

/**
 * L'événement a changé de date : les préparatifs en « J-n » encore à faire
 * suivent. Les tâches faites et celles datées à la main ne bougent pas.
 * Renvoie le nombre de tâches déplacées.
 */
export async function reporterEcheances(evenementId: string, debut: string): Promise<number> {
  const liees = await db.taches.filter(t => t.evenementAssocie === evenementId && !t.deletedAt && !t.archive
    && t.statut !== 'fait' && typeof t.echeanceRelative === 'number').toArray()
  // Série (étape 7) : un préparatif d'une occurrence se compte depuis cette occurrence
  const dep = (await db.evenements.get(evenementId))?.regleRecurrence?.deplacements
  let n = 0
  for (const t of liees) {
    const base = t.occurrence ? (dep?.[t.occurrence] ?? t.occurrence) : debut
    const cible = dateRelative(base, t.echeanceRelative!)
    if (jour(t.dateEcheance ? new Date(t.dateEcheance) : undefined) === cible) continue
    await db.taches.update(t.id, withUpdate<Tache>({ dateEcheance: new Date(`${cible}T00:00:00`) }))
    n++
  }
  return n
}
