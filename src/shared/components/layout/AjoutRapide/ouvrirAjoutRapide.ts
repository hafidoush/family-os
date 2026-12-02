/** Ouvre l'ajout rapide (tâche, événement, idée), avec un jour ou un événement prérempli. */
export interface DetailAjoutRapide { date?: string; evenementId?: string; onglet?: 'tache' | 'evenement' | 'idee' }
export const EVENEMENT_AJOUT_RAPIDE = 'fos:ajout-rapide'
export function ouvrirAjoutRapide(detail?: DetailAjoutRapide) {
  window.dispatchEvent(new CustomEvent<DetailAjoutRapide | undefined>(EVENEMENT_AJOUT_RAPIDE, { detail }))
}
