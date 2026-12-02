import { describe, expect, it } from 'vitest'
import { fromZonedTime } from 'date-fns-tz'
import {
  FUSEAU, PRESET_AR_RAHMAN, PRIERES, REGLAGES_PAR_DEFAUT, estRamadan, hhmm, horairesDuJour,
  jourParis, jourSuivant, normaliserReglages, prochainePriere, type ReglagesPrieres,
} from '../prieres'
import { libellePriere } from '../../../shared/components/Prieres/Prieres'

const paris = (iso: string, h: string) => fromZonedTime(`${iso}T${h}:00`, FUSEAU)
const min = (d: Date) => { const [h, m] = hhmm(d).split(':').map(Number); return h * 60 + m }
const UOIF = REGLAGES_PAR_DEFAUT
const GMP18: ReglagesPrieres = { ...REGLAGES_PAR_DEFAUT, methode: 'gmp18' }

describe('Horaires de prière : calcul de base', () => {
  it('les 5 prières et le Chourouq sont dans l’ordre et du bon jour', () => {
    for (const jour of ['2026-12-02', '2026-06-21', '2026-12-21', '2027-03-28', '2026-10-25']) {
      const h = horairesDuJour(jour, UOIF)
      const suite = [h.fajr, h.chourouq, h.dhuhr, h.asr, h.maghrib, h.isha]
      suite.forEach(d => expect(Number.isNaN(d.getTime())).toBe(false))
      for (let i = 1; i < suite.length; i++) expect(+suite[i]).toBeGreaterThan(+suite[i - 1])
      expect(jourParis(h.fajr)).toBe(jour)
      expect(jourParis(h.isha)).toBe(jour)
    }
  })

  it('UOIF 12° à Décines le 2 décembre 2026 (valeurs vérifiées)', () => {
    const h = horairesDuJour('2026-12-02', UOIF)
    expect([h.fajr, h.chourouq, h.dhuhr, h.asr, h.maghrib, h.isha].map(hhmm))
      .toEqual(['06:51', '08:02', '12:30', '14:38', '16:57', '18:08'])
  })

  it('l’école hanafite retarde l’Asr', () => {
    const shafii = horairesDuJour('2026-06-21', UOIF).asr
    const hanafi = horairesDuJour('2026-06-21', { ...UOIF, ecoleAsr: 'hanafi' }).asr
    expect(min(hanafi) - min(shafii)).toBeGreaterThan(45)
  })

  it('les ajustements décalent chaque prière, sans toucher au Chourouq', () => {
    const base = horairesDuJour('2026-12-02', UOIF)
    const aj = horairesDuJour('2026-12-02', { ...UOIF, ajustements: { fajr: -15, dhuhr: 6, asr: 1, maghrib: 3, isha: 15 } })
    expect(min(aj.fajr) - min(base.fajr)).toBe(-15)
    expect(min(aj.dhuhr) - min(base.dhuhr)).toBe(6)
    expect(min(aj.maghrib) - min(base.maghrib)).toBe(3)
    expect(min(aj.isha) - min(base.isha)).toBe(15)
    expect(hhmm(aj.chourouq)).toBe(hhmm(base.chourouq))
  })

  it('les réglages lus sont bornés (−15 à +15, méthode inconnue → UOIF)', () => {
    const r = normaliserReglages({ methode: 'x' as never, ajustements: { fajr: 40, dhuhr: -99, asr: 2.4, maghrib: 0, isha: 0 }, ishaMinimum: '25:00' })
    expect(r.methode).toBe('uoif')
    expect(r.ajustements).toEqual({ fajr: 15, dhuhr: -15, asr: 2, maghrib: 0, isha: 0 })
    expect(r.ishaMinimum).toBeNull()
  })
})

describe('Changement d’heure (Europe/Paris)', () => {
  it('passage à l’heure d’été (28 mars 2027) : le Dhuhr avance d’une heure à l’horloge', () => {
    const veille = horairesDuJour('2027-03-27', UOIF).dhuhr
    const jour = horairesDuJour('2027-03-28', UOIF).dhuhr
    expect(min(jour) - min(veille)).toBeGreaterThanOrEqual(59)
    expect(min(jour) - min(veille)).toBeLessThanOrEqual(60)
    // En temps réel, le midi solaire ne bouge presque pas
    expect(Math.abs(+jour - +veille - 864e5)).toBeLessThanOrEqual(60_000)
  })

  it('passage à l’heure d’hiver (25 octobre 2026) : le Dhuhr recule d’une heure à l’horloge', () => {
    const veille = horairesDuJour('2026-10-24', UOIF).dhuhr
    const jour = horairesDuJour('2026-10-25', UOIF).dhuhr
    expect(min(veille) - min(jour)).toBeGreaterThanOrEqual(59)
    expect(min(veille) - min(jour)).toBeLessThanOrEqual(60)
  })

  it('le Fajr du jour du changement est déjà à la nouvelle heure', () => {
    // 28 mars 2027 : le Fajr (≈ 6 h 10 CEST) tombe après le saut de 2 h → 3 h
    const h = horairesDuJour('2027-03-28', UOIF)
    expect(h.fajr.toISOString() < paris('2027-03-28', '07:00').toISOString()).toBe(true)
    expect(min(h.fajr)).toBeGreaterThan(5 * 60)
  })
})

describe('Prochaine prière', () => {
  it('pendant l’après-midi : l’Asr du jour', () => {
    const p = prochainePriere(paris('2026-12-02', '13:00'), UOIF)
    expect(p).toMatchObject({ nom: 'asr', date: '2026-12-02' })
  })

  it('après l’Isha : le Fajr du lendemain', () => {
    const p = prochainePriere(paris('2026-12-02', '23:30'), UOIF)
    expect(p).toMatchObject({ nom: 'fajr', date: '2026-12-03' })
  })

  it('passage de minuit : à 0 h 10, le Fajr du même jour', () => {
    const p = prochainePriere(paris('2026-12-03', '00:10'), UOIF)
    expect(p).toMatchObject({ nom: 'fajr', date: '2026-12-03' })
  })

  it('à l’heure exacte d’une prière, on passe à la suivante', () => {
    const asr = horairesDuJour('2026-12-02', UOIF).asr
    expect(prochainePriere(asr, UOIF).nom).toBe('maghrib')
  })

  it('dernier jour du mois et de l’année : le Fajr du 1er', () => {
    expect(prochainePriere(paris('2026-01-31', '23:00'), UOIF)).toMatchObject({ nom: 'fajr', date: '2026-02-01' })
    expect(prochainePriere(paris('2026-12-31', '23:00'), UOIF)).toMatchObject({ nom: 'fajr', date: '2027-01-01' })
    expect(prochainePriere(paris('2028-02-29', '23:00'), UOIF)).toMatchObject({ nom: 'fajr', date: '2028-03-01' })
    expect(jourSuivant('2026-04-30')).toBe('2026-05-01')
    expect(jourSuivant('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('été à 18° : l’Isha tombe après minuit et reste la prochaine prière de la nuit', () => {
    const h = horairesDuJour('2026-06-21', GMP18)
    expect(jourParis(h.isha)).toBe('2026-06-22')
    const p = prochainePriere(paris('2026-06-22', '00:05'), GMP18)
    expect(p.nom).toBe('isha')
    expect(p.date).toBe('2026-06-21')
  })
})

describe('Mosquée Ar-Rahman (réglages sur mesure)', () => {
  // Extraits du calendrier Mawaqit de la mosquée : Fajr, Chourouq, Dhuhr, Asr, Maghrib, Isha
  const MOSQUEE: Record<string, string[]> = {
    '2026-01-31': ['06:42', '08:04', '12:59', '15:22', '17:47', '19:01'],
    '2026-06-21': ['03:56', '05:50', '13:48', '17:54', '21:36', '23:19'],
    '2026-12-02': ['06:38', '08:02', '12:35', '14:37', '17:00', '18:45'],
    '2026-12-21': ['06:52', '08:18', '12:44', '14:42', '17:02', '18:50'],
  }
  for (const [jour, attendu] of Object.entries(MOSQUEE)) {
    it(`${jour} : écart ≤ 2 min (≤ 5 pour l’Isha à 18:45)`, () => {
      const h = horairesDuJour(jour, PRESET_AR_RAHMAN)
      const calc = [h.fajr, h.chourouq, h.dhuhr, h.asr, h.maghrib, h.isha].map(min)
      attendu.forEach((a, i) => {
        const [hh, mm] = a.split(':').map(Number)
        expect(Math.abs(calc[i] - (hh * 60 + mm))).toBeLessThanOrEqual(a === '18:45' ? 5 : 2)
      })
    })
  }

  it('l’Isha ne tombe jamais avant 18 h 50 quand le réglage est actif', () => {
    expect(hhmm(horairesDuJour('2026-12-21', PRESET_AR_RAHMAN).isha)).toBe('18:50')
    expect(hhmm(horairesDuJour('2026-12-21', { ...PRESET_AR_RAHMAN, ishaMinimum: null }).isha) < '18:50').toBe(true)
  })
})

describe('Ramadan', () => {
  const items = [
    { categorie: 'famille', date: '2027-02-10' },
    { categorie: 'ramadan', date: '2027-02-08', dateFin: '2027-03-09' },
  ]
  it('actif seulement pendant la période de l’Agenda', () => {
    expect(estRamadan(items, '2027-02-07')).toBe(false)
    expect(estRamadan(items, '2027-02-08')).toBe(true)
    expect(estRamadan(items, '2027-02-28')).toBe(true)
    expect(estRamadan(items, '2027-03-09')).toBe(true)
    expect(estRamadan(items, '2027-03-10')).toBe(false)
    expect(estRamadan([], '2027-02-20')).toBe(false)
  })
  it('Maghrib devient l’iftar et Fajr la fin du shour, seulement pendant le Ramadan', () => {
    expect(libellePriere('maghrib', true)).toBe('Iftar')
    expect(libellePriere('fajr', true)).toBe('Fin du shour')
    expect(libellePriere('maghrib', false)).toBe('Maghrib')
    expect(PRIERES.filter(p => p !== 'fajr' && p !== 'maghrib').map(p => libellePriere(p, true))).toEqual(['Dhuhr', 'Asr', 'Isha'])
  })
})
