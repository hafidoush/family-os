/**
 * Photo affichée d'un événement (correctif visuel du 03/12/2026).
 *
 * Les événements créés avant la refonte n'ont pas de photo : on en AFFICHE une
 * de la bibliothèque, choisie d'après le titre (« Anniversaire Amel ») ou la
 * catégorie, toujours la même pour un même événement. Rien n'est écrit dans les
 * données : la photo choisie à la main reste prioritaire, et « Sans couverture »
 * est respecté (marqueur SANS_PHOTO).
 */
import type { Evenement } from '../../shared/types'
import { CATEGORIES_EVENEMENT, categorieEvenement, estDiscret } from '../../shared/utils/categoriesEvenement'
import { themeDuTitre } from '../agenda/analyseurSaisie'
import { photosDuTheme } from './bibliotheque'

/** Couverture retirée volontairement : aucune photo, même automatique. */
export const SANS_PHOTO = 'sans'
export const estSansPhoto = (photoId: string | null | undefined) => photoId === SANS_PHOTO

/** Fêtes et vacances importées du calendrier scolaire : pas de photo (ce sont des repères). */
const REPERE = /^(vacances|ferie|sortie-mercredi)-/

function rang(id: string, n: number): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h % n
}

export function photoAffichee(e: Pick<Evenement, 'id' | 'titre' | 'photoId' | 'theme' | 'categorie' | 'type' | 'discret'>): string | undefined {
  if (estSansPhoto(e.photoId)) return undefined
  if (e.photoId) return e.photoId
  if (REPERE.test(e.id) || estDiscret(e)) return undefined
  const theme = e.theme || themeDuTitre(e.titre ?? '') || CATEGORIES_EVENEMENT[categorieEvenement(e)].theme
  const l = photosDuTheme(theme)
  return l[rang(e.id, l.length)]
}
