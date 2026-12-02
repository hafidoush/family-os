/** Éléments communs aux vues : pastille d'événement, tâche cochable, repas. */
import type { ItemAgenda } from '../../core/agenda/agendaItems'
import { TacheService } from '../maison/services/TacheService'
import { IconeCategorie, fondCategorie } from './Pastille'

export const NOMS_REPAS: Record<string, string> = {
  petit_dejeuner: 'Petit-déjeuner', dejeuner: 'Déjeuner', diner: 'Dîner', collation: 'Goûter',
}

/** Adresse de la fiche d'un événement, pour le jour de cette occurrence. */
export function cheminFiche(item: Pick<ItemAgenda, 'sourceId' | 'date'>): string {
  return `/agenda/evenement/${item.sourceId}?date=${item.date}`
}

export function PastilleEvenement({ item, ouvrir }: { item: ItemAgenda; ouvrir?: () => void }) {
  const style = item.categorie ? fondCategorie(item.categorie) : undefined
  if (ouvrir) {
    return (
      <button type="button" className="pastille-evt pastille-evt--bouton" style={style} onClick={ouvrir}>
        {item.categorie && <IconeCategorie categorie={item.categorie} taille={14} />}
        <span className="pastille-evt__titre">{item.titre}</span>
        {item.heure && <span className="pastille-evt__heure">{item.heure}</span>}
      </button>
    )
  }
  return (
    <span className="pastille-evt" style={style}>
      {item.categorie && <IconeCategorie categorie={item.categorie} taille={14} />}
      <span className="pastille-evt__titre">{item.titre}</span>
      {item.heure && <span className="pastille-evt__heure">{item.heure}</span>}
    </span>
  )
}

export function LigneTacheAgenda({ item }: { item: ItemAgenda }) {
  return (
    <li className={`ligne-tache${item.fait ? ' ligne-tache--faite' : ''}`}>
      <button type="button" className="ligne-tache__case" role="checkbox" aria-checked={!!item.fait}
        aria-label={item.fait ? `Rouvrir « ${item.titre} »` : `Marquer « ${item.titre} » comme faite`}
        onClick={() => item.sourceId && (item.fait ? TacheService.rouvrir(item.sourceId) : TacheService.completerTache(item.sourceId))}>
        {item.fait && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>}
      </button>
      <span className="ligne-tache__titre">{item.titre}</span>
      {item.heure && <span className="ligne-tache__heure">{item.heure}</span>}
    </li>
  )
}
