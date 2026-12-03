/**
 * Ma semaine pendant une période (refonte Agenda v2, étape 8) : le temps d'un
 * séjour, la routine habituelle peut être mise en pause ou remplacée par un
 * autre modèle de journée. Les modèles eux-mêmes ne changent jamais.
 *
 * `routinePendant` : absent ou 'habituel' = rien ne change ; 'masquer' =
 * pause ; sinon l'identifiant d'un modèle de journée.
 */
import type { Evenement } from '../../shared/types'
import { jourISO } from '../agenda/agendaItems'

export const PAUSE = 'masquer'

export interface ExceptionRoutine { evenementId: string; titre: string; routine: string }

/** Exception qui vaut pour le jour `k` (la plus récemment créée si plusieurs). */
export function exceptionDuJour(evenements: Evenement[], k: string): ExceptionRoutine | undefined {
  const l = evenements.filter(e => !e.deletedAt && !e.archive && !e.estModele && e.routinePendant && e.routinePendant !== 'habituel'
    && jourISO(new Date(e.dateDebut)) <= k && (e.dateFin ? jourISO(new Date(e.dateFin)) : jourISO(new Date(e.dateDebut))) >= k)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
  const e = l[0]
  return e ? { evenementId: e.id, titre: e.titre, routine: e.routinePendant! } : undefined
}
