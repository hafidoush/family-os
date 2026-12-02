/**
 * Espaces › Routines › Prière : les horaires de la semaine et le lien vers les réglages.
 * Affichage seulement : pas de suivi des prières faites, pas de compteur.
 */
import { useNavigate } from 'react-router-dom'
import { EnTetePage } from '../../shared/components/layout/EnTetePage/EnTetePage'
import { LIBELLES, PRIERES, hhmm, horairesDuJour, jourParis, jourSuivant, prochainePriere } from '../../core/prieres/prieres'
import { useInstant, useReglagesPrieres } from '../../shared/hooks/usePrieres'
import './prieres.css'

const nomJour = (iso: string) => {
  const [a, m, j] = iso.split('-').map(Number)
  return new Date(a, m - 1, j).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })
}

export default function PagePrieres() {
  const navigate = useNavigate()
  const reglages = useReglagesPrieres()
  const maintenant = useInstant()
  if (!reglages) return null
  const aujourdhui = jourParis(maintenant)
  const jours = Array.from({ length: 7 }, (_, i) => jourSuivant(aujourdhui, i))
  const prochaine = prochainePriere(maintenant, reglages)
  const ouvrirReglages = () => { try { sessionStorage.setItem('tab:parametres', 'prieres') } catch { /* ignoré */ } navigate('/parametres') }

  return (
    <div className="prieres">
      <EnTetePage titre="Prière" sousTitre="Routines" />
      <div className="prieres__corps">
        <p className="prieres__lieu">{reglages.lieu}</p>
        <div className="prieres__tableau" role="table" aria-label="Horaires de la semaine">
          <div className="prieres__rang prieres__rang--tete" role="row">
            <span role="columnheader" />
            {PRIERES.map(p => <span key={p} role="columnheader">{LIBELLES[p]}</span>)}
          </div>
          {jours.map(j => {
            const h = horairesDuJour(j, reglages)
            return (
              <div key={j} className={`prieres__rang${j === aujourdhui ? ' prieres__rang--auj' : ''}`} role="row">
                <span role="rowheader" className="prieres__jour">{nomJour(j)}<small>Chourouq {hhmm(h.chourouq)}</small></span>
                {PRIERES.map(p => (
                  <span key={p} role="cell" className={prochaine.date === j && prochaine.nom === p ? 'prieres__prochaine' : undefined}>{hhmm(h[p])}</span>
                ))}
              </div>
            )
          })}
        </div>
        <button type="button" className="prieres__reglages" onClick={ouvrirReglages}>Réglages des horaires</button>
        <p className="prieres__note">Calculés sur ce téléphone, sans connexion. Les rappels restent dans ton application de mosquée.</p>
      </div>
    </div>
  )
}
