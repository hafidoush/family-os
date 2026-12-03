/**
 * Filet de sécurité autour de chaque page (Cuisine, Agenda…).
 * Si une page plante ou n'arrive pas à se télécharger, on affiche un message
 * calme et un bouton « Recharger » au lieu d'un écran blanc ou figé.
 * La cause technique est écrite en petit : une capture d'écran suffit pour la retrouver.
 */
import { Component, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface Props { children: ReactNode }
interface Etat { erreur: Error | null }

class Filet extends Component<Props, Etat> {
  state: Etat = { erreur: null }

  static getDerivedStateFromError(erreur: Error): Etat {
    return { erreur }
  }

  componentDidCatch(erreur: Error) {
    console.error('[Page] impossible d’afficher la page :', erreur)
    // Morceau de page d'une ancienne version (après une mise en ligne) : un seul rechargement automatique
    const perime = /error loading dynamically imported module|failed to fetch dynamically imported module|importing a module script failed/i
    if (perime.test(erreur.message) && !sessionStorage.getItem('family-os:chunk-reload')) {
      sessionStorage.setItem('family-os:chunk-reload', '1')
      void this.recharger(false)
    }
  }

  recharger = async (manuel = true) => {
    // Vide l'ancienne version gardée par l'iPhone, puis recharge depuis Internet
    try {
      const regs = await navigator.serviceWorker?.getRegistrations() ?? []
      await Promise.all(regs.map(r => r.unregister()))
      const cles = await caches?.keys() ?? []
      await Promise.all(cles.map(c => caches.delete(c)))
    } catch {
      // on recharge dans tous les cas
    }
    if (manuel) sessionStorage.removeItem('family-os:chunk-reload')
    window.location.reload()
  }

  render() {
    const { erreur } = this.state
    if (!erreur) return this.props.children
    return (
      <div style={{ padding: '48px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
        <p style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
          Cette page n’a pas pu s’ouvrir
        </p>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0, maxWidth: 300 }}>
          Vos données ne sont pas touchées. Rechargez pour récupérer la dernière version de l’application.
        </p>
        <button
          type="button"
          onClick={() => void this.recharger()}
          style={{
            marginTop: 6, minHeight: 44, padding: '0 22px', borderRadius: 999, border: 0, cursor: 'pointer',
            background: 'var(--color-lavender-500, #8b7fd6)', color: '#fff', fontSize: 15, fontWeight: 600,
          }}
        >
          Recharger
        </button>
        <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '10px 0 0', maxWidth: 320, wordBreak: 'break-word' }}>
          {erreur.name} : {erreur.message}
        </p>
      </div>
    )
  }
}

/** Repart de zéro à chaque changement de page. */
export function ErreurModule({ children }: Props) {
  const { pathname } = useLocation()
  return <Filet key={pathname.split('/')[1] ?? ''}>{children}</Filet>
}
