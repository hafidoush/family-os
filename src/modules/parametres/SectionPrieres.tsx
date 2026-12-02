/**
 * Paramètres › Prières : lieu, méthode, école de l'Asr, réglages minute par minute.
 * Tout est calculé sur l'appareil ; la position n'est envoyée nulle part
 * (parametresSync n'est pas synchronisée avec le cloud).
 */
import { useState } from 'react'
import {
  LIBELLES, METHODES, PRESET_AR_RAHMAN, PRIERES, hhmm, horairesDuJour, jourParis,
  type MethodePriere, type NomPriere,
} from '../../core/prieres/prieres'
import { useReglagesPrieresEditable } from '../../shared/hooks/usePrieres'
import './SectionPrieres.css'

function Nombre({ valeur, pas, min, max, onValider, label }: { valeur: number; pas: number; min: number; max: number; onValider: (n: number) => void; label: string }) {
  return (
    <input key={valeur} className="param-form__input sp-nombre" type="number" inputMode="decimal" step={pas} min={min} max={max}
      defaultValue={valeur} aria-label={label}
      onBlur={e => { const n = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(n) && n !== valeur) onValider(n) }} />
  )
}

export function SectionPrieres() {
  const { reglages: r, save } = useReglagesPrieresEditable()
  const [etatPosition, setEtatPosition] = useState<string | null>(null)
  if (!r) return null
  const aujourdhui = jourParis(new Date())
  const h = horairesDuJour(aujourdhui, r)

  const utiliserMaPosition = () => {
    if (!('geolocation' in navigator)) { setEtatPosition('La position n’est pas disponible sur cet appareil.'); return }
    setEtatPosition('Recherche de ta position…')
    // Une seule lecture, sans suivi (pas de watchPosition).
    navigator.geolocation.getCurrentPosition(
      pos => {
        save({ lieu: 'Ma position', latitude: Math.round(pos.coords.latitude * 1e4) / 1e4, longitude: Math.round(pos.coords.longitude * 1e4) / 1e4 })
        setEtatPosition('Position enregistrée sur cet appareil.')
      },
      () => setEtatPosition('Position non obtenue. Tu peux saisir les coordonnées à la main.'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    )
  }
  const ajuster = (p: NomPriere, delta: number) => save({ ajustements: { ...r.ajustements, [p]: Math.max(-15, Math.min(15, r.ajustements[p] + delta)) } })

  return (
    <div className="param-section sp">
      <h2 className="param-section__title">Horaires de prière</h2>
      <p className="param-section-desc sp-desc">
        Calculés sur ce téléphone, sans connexion. Ta position n’est envoyée nulle part. Pas de rappel ni de son : seulement l’affichage.
      </p>

      <div className="sp-apercu" aria-label="Aujourd’hui">
        {PRIERES.map(p => <span key={p}><small>{LIBELLES[p]}</small><b>{hhmm(h[p])}</b></span>)}
        <span className="sp-apercu__chourouq">Chourouq {hhmm(h.chourouq)}</span>
      </div>

      <button type="button" className="sp-preset" onClick={() => save(PRESET_AR_RAHMAN)}>
        <b>Caler sur la mosquée Ar-Rahman (Décines)</b>
        <span>Fajr 14,5°, Isha 13,5°, Isha jamais avant 18 h 50, réglages de la mosquée</span>
      </button>

      <p className="param-section__subtitle">Lieu</p>
      <div className="param-field">
        <label className="param-label" htmlFor="sp-lieu">Nom</label>
        <input id="sp-lieu" key={r.lieu} className="param-form__input" defaultValue={r.lieu}
          onBlur={e => e.target.value.trim() && e.target.value !== r.lieu && save({ lieu: e.target.value.trim() })} />
      </div>
      <div className="sp-ligne">
        <div className="param-field"><label className="param-label">Latitude</label>
          <Nombre label="Latitude" valeur={r.latitude} pas={0.0001} min={-65} max={65} onValider={n => save({ latitude: n })} /></div>
        <div className="param-field"><label className="param-label">Longitude</label>
          <Nombre label="Longitude" valeur={r.longitude} pas={0.0001} min={-180} max={180} onValider={n => save({ longitude: n })} /></div>
      </div>
      <button type="button" className="param-form__btn-secondary sp-position" onClick={utiliserMaPosition}>Utiliser ma position</button>
      {etatPosition && <p className="sp-etat">{etatPosition}</p>}

      <p className="param-section__subtitle">Méthode de calcul</p>
      <div className="sp-choix" role="radiogroup" aria-label="Méthode de calcul">
        {METHODES.map(m => (
          <button key={m.cle} type="button" role="radio" aria-checked={r.methode === m.cle}
            className={`sp-option${r.methode === m.cle ? ' sp-option--on' : ''}`} onClick={() => save({ methode: m.cle as MethodePriere })}>
            <b>{m.libelle}</b><span>{m.detail}</span>
          </button>
        ))}
      </div>
      {r.methode === 'perso' && (
        <div className="sp-ligne">
          <div className="param-field"><label className="param-label">Angle du Fajr (°)</label>
            <Nombre label="Angle du Fajr" valeur={r.angleFajr} pas={0.5} min={8} max={20} onValider={n => save({ angleFajr: n })} /></div>
          <div className="param-field"><label className="param-label">Angle de l’Isha (°)</label>
            <Nombre label="Angle de l’Isha" valeur={r.angleIsha} pas={0.5} min={8} max={20} onValider={n => save({ angleIsha: n })} /></div>
        </div>
      )}

      <p className="param-section__subtitle">Asr</p>
      <div className="sp-choix sp-choix--deux" role="radiogroup" aria-label="École de l’Asr">
        {([['shafii', 'Shafi’ite', 'Ombre = 1 fois'], ['hanafi', 'Hanafite', 'Ombre = 2 fois']] as const).map(([cle, l, d]) => (
          <button key={cle} type="button" role="radio" aria-checked={r.ecoleAsr === cle}
            className={`sp-option${r.ecoleAsr === cle ? ' sp-option--on' : ''}`} onClick={() => save({ ecoleAsr: cle })}>
            <b>{l}</b><span>{d}</span>
          </button>
        ))}
      </div>

      <p className="param-section__subtitle">Ajustements (minutes)</p>
      <p className="sp-etat">Pour coller aux horaires de ta mosquée, de −15 à +15.</p>
      <ul className="sp-ajustements">
        {PRIERES.map(p => (
          <li key={p}>
            <span className="sp-ajustements__nom">{LIBELLES[p]}</span>
            <button type="button" onClick={() => ajuster(p, -1)} disabled={r.ajustements[p] <= -15} aria-label={`${LIBELLES[p]} : une minute plus tôt`}>−</button>
            <output aria-live="polite">{r.ajustements[p] > 0 ? `+${r.ajustements[p]}` : r.ajustements[p]}</output>
            <button type="button" onClick={() => ajuster(p, 1)} disabled={r.ajustements[p] >= 15} aria-label={`${LIBELLES[p]} : une minute plus tard`}>+</button>
            <span className="sp-ajustements__heure">{hhmm(h[p])}</span>
          </li>
        ))}
      </ul>

      <p className="param-section__subtitle">Isha en hiver</p>
      <label className="sp-bascule">
        <input type="checkbox" checked={!!r.ishaMinimum} onChange={e => save({ ishaMinimum: e.target.checked ? '18:50' : null })} />
        <span>Isha jamais avant</span>
        <input type="time" className="param-form__input sp-heure" value={r.ishaMinimum ?? '18:50'} disabled={!r.ishaMinimum}
          onChange={e => e.target.value && save({ ishaMinimum: e.target.value })} aria-label="Heure minimale de l’Isha" />
      </label>
    </div>
  )
}
