/**
 * Programme d'un événement (refonte Agenda v2, étape 6) : ordre choisi à la
 * main (champ `ordre`), sinon l'heure. Mode Jour J : étape actuelle et suivante.
 */
import type { ElementEvenement } from '../../shared/types'
import { db } from '../db/database'
import { withUpdate } from '../db/helpers'

type Etape = Pick<ElementEvenement, 'id' | 'ordre' | 'time' | 'date'>

/** Ordre d'affichage : l'ordre choisi à la main d'abord, puis l'heure. */
export function trierProgramme<T extends Etape>(it: T[]): T[] {
  return [...it].sort((a, b) => (a.ordre ?? 1e9) - (b.ordre ?? 1e9) || (a.time ?? '99').localeCompare(b.time ?? '99'))
}

/** Nouvel ordre après avoir monté (-1) ou descendu (+1) une étape. */
export function deplacer<T extends Etape>(it: T[], id: string, sens: -1 | 1): T[] {
  const l = trierProgramme(it), i = l.findIndex(x => x.id === id), j = i + sens
  if (i < 0 || j < 0 || j >= l.length) return l
  ;[l[i], l[j]] = [l[j], l[i]]
  return l
}

/** Enregistre l'ordre (10, 20, 30…) seulement pour les étapes qui changent. */
export async function enregistrerOrdre(l: Etape[]): Promise<void> {
  for (const [i, x] of l.entries()) {
    const ordre = (i + 1) * 10
    if (x.ordre !== ordre) await db.elementsEvenement.update(x.id, withUpdate<ElementEvenement>({ ordre }))
  }
}

/**
 * Étape en cours le jour J : la dernière dont l'heure est passée
 * (avant la première : la première). `maintenant` en minutes depuis minuit.
 */
export function etapeEnCours(l: Pick<ElementEvenement, 'time'>[], maintenant: number): number {
  let idx = 0
  l.forEach((x, i) => {
    if (!x.time) return
    const [h, m] = x.time.split(':').map(Number)
    if (h * 60 + m <= maintenant) idx = i
  })
  return idx
}
