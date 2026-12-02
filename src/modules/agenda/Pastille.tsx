/** Visuel d'un événement sans photo : la couleur de sa catégorie et son icône. */
import { APPARENCE_CATEGORIE } from '../../shared/utils/categoriesEvenement'
import type { CategorieEvenement } from '../../shared/types'

export function IconeCategorie({ categorie, taille = 16 }: { categorie: CategorieEvenement; taille?: number }) {
  const a = APPARENCE_CATEGORIE[categorie]
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke={a.encre} strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={a.icone} />
    </svg>
  )
}

export function fondCategorie(categorie: CategorieEvenement): { background: string; color: string } {
  const a = APPARENCE_CATEGORIE[categorie]
  return { background: a.fond, color: a.encre }
}
