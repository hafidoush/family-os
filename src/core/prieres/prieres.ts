/**
 * FAMILY OS — Horaires de prière
 *
 * Calculés sur l'appareil avec adhan-js (MIT), sans connexion ni service extérieur.
 * Affichage seulement : pas de notification, pas de suivi des prières faites.
 * Toutes les heures sont exprimées en Europe/Paris (heure d'été / d'hiver comprise).
 */
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes, type CalculationParameters } from 'adhan'
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

export const FUSEAU = 'Europe/Paris'

export type NomPriere = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'
export const PRIERES: NomPriere[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
export const LIBELLES: Record<NomPriere, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }

export type MethodePriere = 'uoif' | 'angle15' | 'gmp18' | 'mwl' | 'perso'
export const METHODES: { cle: MethodePriere; libelle: string; detail: string }[] = [
  { cle: 'uoif', libelle: 'Musulmans de France (UOIF)', detail: 'Fajr et Isha à 12°' },
  { cle: 'angle15', libelle: 'Angle de 15°', detail: 'Fajr et Isha à 15°' },
  { cle: 'gmp18', libelle: 'Grande Mosquée de Paris', detail: 'Fajr et Isha à 18°' },
  { cle: 'mwl', libelle: 'Ligue islamique mondiale', detail: 'Fajr à 18°, Isha à 17°' },
  { cle: 'perso', libelle: 'Personnalisée', detail: 'Tes propres angles' },
]

export interface ReglagesPrieres {
  lieu: string
  latitude: number
  longitude: number
  methode: MethodePriere
  /** Seulement pour la méthode personnalisée */
  angleFajr: number
  angleIsha: number
  ecoleAsr: 'shafii' | 'hanafi'
  /** Minutes ajoutées à chaque prière, de −15 à +15 */
  ajustements: Record<NomPriere, number>
  /** « Isha jamais avant HH:MM » (heure de Paris), ou null */
  ishaMinimum: string | null
}

export const REGLAGES_PAR_DEFAUT: ReglagesPrieres = {
  lieu: 'Décines-Charpieu',
  latitude: 45.7686,
  longitude: 4.9586,
  methode: 'uoif',
  angleFajr: 12,
  angleIsha: 12,
  ecoleAsr: 'shafii',
  ajustements: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  ishaMinimum: null,
}

/**
 * Réglages qui collent au calendrier de la mosquée Ar-Rahman (Décines),
 * établis en comparant janvier, juin et décembre 2026 (écart ≤ 1 min sur 9 jours sur 10).
 */
export const PRESET_AR_RAHMAN: ReglagesPrieres = {
  lieu: 'Mosquée Ar-Rahman, Décines',
  latitude: 45.7710,
  longitude: 4.9610,
  methode: 'perso',
  angleFajr: 14.5,
  angleIsha: 13.5,
  ecoleAsr: 'shafii',
  ajustements: { fajr: 1, dhuhr: 6, asr: 1, maghrib: 3, isha: 0 },
  ishaMinimum: '18:50',
}

const borne = (n: unknown, min: number, max: number, defaut: number) => {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : defaut
  return Math.min(max, Math.max(min, v))
}

/** Complète et borne des réglages lus depuis le stockage (valeurs manquantes ou hors limites). */
export function normaliserReglages(brut: Partial<ReglagesPrieres> | null | undefined): ReglagesPrieres {
  const r = { ...REGLAGES_PAR_DEFAUT, ...(brut ?? {}) }
  const aj = { ...REGLAGES_PAR_DEFAUT.ajustements, ...(brut?.ajustements ?? {}) }
  return {
    lieu: typeof r.lieu === 'string' && r.lieu.trim() ? r.lieu : REGLAGES_PAR_DEFAUT.lieu,
    latitude: borne(r.latitude, -65, 65, REGLAGES_PAR_DEFAUT.latitude),
    longitude: borne(r.longitude, -180, 180, REGLAGES_PAR_DEFAUT.longitude),
    methode: METHODES.some(m => m.cle === r.methode) ? r.methode : 'uoif',
    angleFajr: borne(r.angleFajr, 8, 20, 12),
    angleIsha: borne(r.angleIsha, 8, 20, 12),
    ecoleAsr: r.ecoleAsr === 'hanafi' ? 'hanafi' : 'shafii',
    ajustements: Object.fromEntries(PRIERES.map(p => [p, Math.round(borne(aj[p], -15, 15, 0))])) as Record<NomPriere, number>,
    ishaMinimum: typeof r.ishaMinimum === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.ishaMinimum) ? r.ishaMinimum : null,
  }
}

function parametres(r: ReglagesPrieres): CalculationParameters {
  let p: CalculationParameters
  switch (r.methode) {
    case 'mwl': p = CalculationMethod.MuslimWorldLeague(); break
    default: {
      p = CalculationMethod.Other()
      const angle = r.methode === 'uoif' ? [12, 12] : r.methode === 'angle15' ? [15, 15] : r.methode === 'gmp18' ? [18, 18] : [r.angleFajr, r.angleIsha]
      p.fajrAngle = angle[0]
      p.ishaAngle = angle[1]
    }
  }
  p.madhab = r.ecoleAsr === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi
  // Autour du 21 juin, à 18°, l'Isha tombe après minuit (≈ 0 h 15 à Décines) :
  // par sécurité, Fajr et Isha restent bornés par le milieu de la nuit.
  p.highLatitudeRule = HighLatitudeRule.MiddleOfTheNight
  p.adjustments = { ...p.adjustments, ...r.ajustements }
  return p
}

export interface HorairesJour {
  /** Jour civil (AAAA-MM-JJ), en heure de Paris */
  date: string
  fajr: Date
  chourouq: Date
  dhuhr: Date
  asr: Date
  maghrib: Date
  isha: Date
}

/** Les 5 prières et le Chourouq d'un jour donné (AAAA-MM-JJ). */
export function horairesDuJour(date: string, reglages: ReglagesPrieres): HorairesJour {
  const [a, m, j] = date.split('-').map(Number)
  // adhan lit l'année, le mois et le jour locaux de cette date : seul le jour civil compte.
  const t = new PrayerTimes(new Coordinates(reglages.latitude, reglages.longitude), new Date(a, m - 1, j), parametres(reglages))
  let isha = t.isha
  if (reglages.ishaMinimum) {
    const plancher = fromZonedTime(`${date}T${reglages.ishaMinimum}:00`, FUSEAU)
    if (isha < plancher) isha = plancher
  }
  return { date, fajr: t.fajr, chourouq: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha }
}

/** « 14:32 » en heure de Paris. */
export const hhmm = (d: Date) => formatInTimeZone(d, FUSEAU, 'HH:mm')
/** Jour civil à Paris d'un instant. */
export const jourParis = (d: Date) => formatInTimeZone(d, FUSEAU, 'yyyy-MM-dd')

export function jourSuivant(date: string, n = 1): string {
  const [a, m, j] = date.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1, j + n))
  return d.toISOString().slice(0, 10)
}

export interface ProchainePriere {
  nom: NomPriere
  heure: Date
  /** Jour civil (Paris) auquel la prière appartient */
  date: string
}

/** La prochaine prière après `maintenant`. Après l'Isha, c'est le Fajr du lendemain. */
export function prochainePriere(maintenant: Date, reglages: ReglagesPrieres): ProchainePriere {
  const aujourdhui = jourParis(maintenant)
  // L'Isha de la veille peut tomber après minuit (été, angles élevés).
  const veille = horairesDuJour(jourSuivant(aujourdhui, -1), reglages)
  if (veille.isha > maintenant) return { nom: 'isha', heure: veille.isha, date: veille.date }
  for (const jour of [aujourdhui, jourSuivant(aujourdhui)]) {
    const h = horairesDuJour(jour, reglages)
    const p = PRIERES.find(n => h[n] > maintenant)
    if (p) return { nom: p, heure: h[p], date: jour }
  }
  const demain = horairesDuJour(jourSuivant(aujourdhui), reglages)
  return { nom: 'fajr', heure: demain.fajr, date: demain.date }
}

/** Fajr, Isha et Maghrib la nuit ou au crépuscule (lune) ; Dhuhr et Asr le jour (soleil). */
export const iconePriere = (p: NomPriere) => (p === 'dhuhr' || p === 'asr' ? 'sun' : 'moon')

/** Vrai si une période « Ramadan » de l'Agenda couvre ce jour. */
export function estRamadan(items: { categorie?: string; date: string; dateFin?: string }[], jour: string): boolean {
  return items.some(i => i.categorie === 'ramadan' && (i.date === jour || (i.dateFin !== undefined && i.date <= jour && i.dateFin >= jour)))
}
