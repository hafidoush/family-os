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
import { photosDuTheme, themeActuel } from './bibliotheque'

/** Couverture retirée volontairement : aucune photo, même automatique. */
export const SANS_PHOTO = 'sans'
export const estSansPhoto = (photoId: string | null | undefined) => photoId === SANS_PHOTO

/** Catégories qui gardent toujours leur icône, quel que soit le titre (« Préfecture titre de séjour »). */
const ICONE_SEULE = new Set(['admin', 'sante', 'travail'])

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
  const cat = categorieEvenement(e)
  if (ICONE_SEULE.has(cat)) return undefined
  // La situation du titre d'abord (« Marché de Noël de l'école »), puis le thème enregistré, puis la catégorie.
  // Administratif, Rendez-vous, Travail et Santé n'ont pas de thème : l'icône suffit.
  const theme = themeDuTitre(e.titre ?? '') || themeActuel(e.theme) || CATEGORIES_EVENEMENT[cat].theme
  const l = photosDuTheme(theme)
  return l.length ? l[rang(e.id, l.length)] : undefined
}
