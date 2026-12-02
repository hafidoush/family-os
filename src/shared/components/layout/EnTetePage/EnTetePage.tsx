/**
 * FAMILY OS — En-tête des destinations (phase 2)
 * Titre, sous-titre facultatif, et l'icône discrète des Paramètres.
 */
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import './EnTetePage.css'

export function BoutonParametres() {
  const navigate = useNavigate()
  return (
    <button type="button" className="entete-page__parametres" aria-label="Paramètres" onClick={() => navigate('/parametres')}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </button>
  )
}

export function EnTetePage({ titre, sousTitre, parametres, actions }: {
  titre: string
  sousTitre?: string
  parametres?: boolean
  actions?: ReactNode
}) {
  return (
    <header className="entete-page">
      <div>
        {sousTitre && <p className="entete-page__sous-titre">{sousTitre}</p>}
        <h1 className="entete-page__titre">{titre}</h1>
      </div>
      <div className="entete-page__actions">
        {actions}
        {parametres && <BoutonParametres />}
      </div>
    </header>
  )
}
