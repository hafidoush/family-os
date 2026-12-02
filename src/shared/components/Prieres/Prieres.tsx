/**
 * FAMILY OS — Horaires de prière : petits éléments d'affichage partagés.
 * Affichage seulement : pas de notification, pas de compteur, pas de suivi.
 */
import { heureAffichee } from '../../../core/maSemaine/modeles'
import {
  LIBELLES, PRIERES, hhmm, horairesDuJour, iconePriere, jourParis, prochainePriere,
  type HorairesJour, type NomPriere, type ReglagesPrieres,
} from '../../../core/prieres/prieres'
import { useInstant, useRamadan, useReglagesPrieres } from '../../hooks/usePrieres'
import { Icone } from '../IconeAgenda/IconeAgenda'
import './Prieres.css'

export const heure = (d: Date) => heureAffichee(hhmm(d))

/** Nom affiché : pendant le Ramadan, le Maghrib est l'iftar et le Fajr la fin du shour. */
export function libellePriere(p: NomPriere, ramadan: boolean): string {
  if (ramadan && p === 'maghrib') return 'Iftar'
  if (ramadan && p === 'fajr') return 'Fin du shour'
  return LIBELLES[p]
}

/** Accueil : « Asr à 14 h 32 » ; pendant le Ramadan, « Iftar à 18 h 52 » en grand. */
export function ProchainePriereAccueil({ ouvrir }: { ouvrir?: () => void }) {
  const reglages = useReglagesPrieres()
  const maintenant = useInstant()
  const aujourdhui = jourParis(maintenant)
  const ramadanAujourdhui = useRamadan(aujourdhui)
  const prochaine = reglages ? prochainePriere(maintenant, reglages) : null
  const ramadanProchaine = useRamadan(prochaine?.date ?? aujourdhui)
  if (!reglages || !prochaine) return null
  const iftar = ramadanAujourdhui ? horairesDuJour(aujourdhui, reglages).maghrib : null
  return (
    <>
      {iftar && iftar > maintenant && (
        <button type="button" className="priere-iftar" onClick={ouvrir}>
          <Icone nom="moon" taille={22} trait={1.6} />
          <span>Iftar à <b>{heure(iftar)}</b></span>
        </button>
      )}
      <button type="button" className="priere-prochaine" onClick={ouvrir}>
        <Icone nom={iconePriere(prochaine.nom)} taille={15} trait={1.7} />
        <span>{libellePriere(prochaine.nom, ramadanProchaine)} à <b>{heure(prochaine.heure)}</b>
          {prochaine.date !== aujourdhui && <span className="priere-prochaine__demain"> demain</span>}</span>
      </button>
    </>
  )
}

/** Page du jour : les 5 horaires en une ligne compacte, la prochaine mise en avant. */
export function LignePrieresJour({ date }: { date: string }) {
  const reglages = useReglagesPrieres()
  const maintenant = useInstant()
  const ramadan = useRamadan(date)
  if (!reglages) return null
  const h = horairesDuJour(date, reglages)
  const prochaine = prochainePriere(maintenant, reglages)
  return (
    <div className="prieres-jour" aria-label="Horaires de prière">
      {PRIERES.map(p => {
        const enAvant = prochaine.date === date && prochaine.nom === p
        return (
          <span key={p} className={`prieres-jour__item${enAvant ? ' prieres-jour__item--prochaine' : ''}`}>
            <small>{libellePriere(p, ramadan)}</small>
            <b>{hhmm(h[p])}</b>
          </span>
        )
      })}
      <span className="prieres-jour__chourouq">Chourouq {hhmm(h.chourouq)}</span>
    </div>
  )
}

/** Repère de la frise : fin trait horizontal + pastille « Dhuhr · 12 h 41 ». */
export function RepereFrise({ p, d, ramadan }: { p: NomPriere; d: Date; ramadan: boolean }) {
  return (
    <div className="priere-repere" aria-label={`${libellePriere(p, ramadan)} à ${heure(d)}`}>
      <span className="priere-repere__trait" aria-hidden="true" />
      <span className="priere-repere__pastille"><Icone nom={iconePriere(p)} taille={11} trait={1.7} />{libellePriere(p, ramadan)} · {heure(d)}</span>
    </div>
  )
}

/** Horaires d'un jour pour la frise (null tant que les réglages chargent). */
export function useHorairesJour(date: string): { h: HorairesJour; reglages: ReglagesPrieres } | null {
  const reglages = useReglagesPrieres()
  return reglages ? { h: horairesDuJour(date, reglages), reglages } : null
}
