/** Ouvre l'ajout rapide, avec un jour ou un événement prérempli. */
export interface DetailAjoutRapide {
  date?: string
  evenementId?: string
  /** Type imposé au départ (reste modifiable d'un toucher) */
  onglet?: 'tache' | 'evenement' | 'idee' | 'achat'
  /** Ajout depuis un jour précis : Événement, Tâche ou Achat (pas d'Idée, qui n'a pas de date) */
  depuisJour?: boolean
}
export const EVENEMENT_AJOUT_RAPIDE = 'fos:ajout-rapide'
export function ouvrirAjoutRapide(detail?: DetailAjoutRapide) {
  window.dispatchEvent(new CustomEvent<DetailAjoutRapide | undefined>(EVENEMENT_AJOUT_RAPIDE, { detail }))
}
