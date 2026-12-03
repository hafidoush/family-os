/**
 * Inspirations et menu d'un événement (refonte Agenda v2, étape 6).
 * Le menu est rangé dans les idées (filtre « menu », recetteId) : une version
 * plus ancienne de l'appli l'affiche simplement comme une idée. La recette
 * reste dans Cuisine ; on ne garde que son identifiant et son nom.
 */
import type { ElementEvenement } from '../../shared/types'

export const FILTRE_MENU = 'menu'
export const FILTRES_SUGGERES = ['Déco', 'Gâteau', 'Tenues', 'Cadeaux', 'Activités']

export const estMenu = (x: Pick<ElementEvenement, 'filtre' | 'recetteId'>) => !!x.recetteId || x.filtre === FILTRE_MENU

/** Filtres présents dans les idées (sans le menu), dans l'ordre d'apparition. */
export function filtresDes(it: Pick<ElementEvenement, 'filtre' | 'recetteId'>[]): string[] {
  const vus: string[] = []
  for (const x of it) {
    const f = x.filtre?.trim()
    if (f && !estMenu(x) && !vus.some(v => v.toLowerCase() === f.toLowerCase())) vus.push(f)
  }
  return vus
}

/** Idées affichées pour un filtre ('' = tout, 'menu' = le menu). */
export function filtrerIdees<T extends Pick<ElementEvenement, 'filtre' | 'recetteId'>>(it: T[], filtre: string): T[] {
  if (!filtre) return it
  if (filtre === FILTRE_MENU) return it.filter(estMenu)
  return it.filter(x => !estMenu(x) && x.filtre?.trim().toLowerCase() === filtre.toLowerCase())
}
