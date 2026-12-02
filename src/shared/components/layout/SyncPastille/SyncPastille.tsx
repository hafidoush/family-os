/**
 * FAMILY OS — Pastille de synchronisation (phase 1, étape 8)
 * Un petit point discret, visible partout (barre du bas sur iPhone, barre
 * latérale sur grand écran). Le toucher affiche l'état en une phrase.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSyncStatus, type SyncStatus } from '../../../../core/sync/useSyncStatus'
import './SyncPastille.css'

function depuis(d: Date | null): string {
  if (!d) return 'jamais'
  const min = Math.round((Date.now() - d.getTime()) / 60000)
  if (min < 1) return "à l'instant"
  if (min < 60) return `il y a ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `il y a ${h} h`
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
}

export function texteSync(s: Pick<SyncStatus, 'state' | 'pendingCount' | 'lastPullAt'>): { titre: string; detail: string } {
  const derniere = `Dernière synchronisation : ${depuis(s.lastPullAt)}`
  switch (s.state) {
    case 'offline':
      return { titre: 'Hors ligne', detail: 'Tes modifications restent sur cet appareil et partiront au retour du réseau.' }
    case 'syncing':
      return { titre: 'Synchronisation en cours', detail: derniere }
    case 'pending':
      return {
        titre: s.pendingCount > 1 ? `${s.pendingCount} modifications en attente` : '1 modification en attente',
        detail: "Elles partiront au cloud dans un instant.",
      }
    case 'error':
      return { titre: 'La synchronisation a besoin d’attention', detail: 'Le détail est dans Paramètres › Synchronisation.' }
    default:
      return { titre: 'Tout est synchronisé', detail: derniere }
  }
}

export function SyncPastille({ variante }: { variante: 'barre' | 'laterale' }) {
  const statut = useSyncStatus()
  const [ouvert, setOuvert] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { titre, detail } = texteSync(statut)

  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOuvert(false) }
    document.addEventListener('pointerdown', fermer)
    return () => document.removeEventListener('pointerdown', fermer)
  }, [ouvert])

  return (
    <div ref={ref} className={`sync-pastille sync-pastille--${variante}`}>
      <button
        type="button"
        className="sync-pastille__bouton"
        aria-label={`Synchronisation : ${titre}`}
        aria-expanded={ouvert}
        onClick={() => setOuvert(o => !o)}
      >
        <span className={`sync-pastille__point sync-pastille__point--${statut.state}`} />
      </button>
      {ouvert && (
        <div className="sync-pastille__bulle" role="status">
          <p className="sync-pastille__titre">{titre}</p>
          <p className="sync-pastille__detail">{detail}</p>
          {statut.state === 'error' && (
            <button type="button" className="sync-pastille__lien"
              onClick={() => { setOuvert(false); navigate('/parametres') }}>
              Ouvrir Paramètres
            </button>
          )}
        </div>
      )}
    </div>
  )
}
