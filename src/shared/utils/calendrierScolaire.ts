/**
 * Calendrier scolaire Zone A (académie de Lyon) + jours fériés France
 * Années scolaires 2025-2026 et 2026-2027
 */

// ─── Calcul de Pâques (algorithme de Butcher) ────────────────────────────────

function datesPaques(annee: number): Date {
  const a = annee % 19
  const b = Math.floor(annee / 100)
  const c = annee % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mois = Math.floor((h + l - 7 * m + 114) / 31) - 1 // 0-indexed
  const jour = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(annee, mois, jour)
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

// Date locale AAAA-MM-JJ (toISOString passait en UTC : en France, minuit devenait la veille)
function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ─── Jours fériés France ──────────────────────────────────────────────────────

export interface JourFerie {
  date: string // YYYY-MM-DD
  label: string
}

function getJoursFeries(annee: number): JourFerie[] {
  const paques = datesPaques(annee)
  return [
    { date: `${annee}-01-01`, label: 'Jour de l\'An' },
    { date: toISO(addDays(paques, 1)),  label: 'Lundi de Pâques' },
    { date: `${annee}-05-01`, label: 'Fête du Travail' },
    { date: `${annee}-05-08`, label: 'Victoire 1945' },
    { date: toISO(addDays(paques, 39)), label: 'Ascension' },
    { date: toISO(addDays(paques, 50)), label: 'Lundi de Pentecôte' },
    { date: `${annee}-07-14`, label: 'Fête Nationale' },
    { date: `${annee}-08-15`, label: 'Assomption' },
    { date: `${annee}-11-01`, label: 'Toussaint' },
    { date: `${annee}-11-11`, label: 'Armistice' },
    { date: `${annee}-12-25`, label: 'Noël' },
  ]
}

// ─── Vacances scolaires Zone A ────────────────────────────────────────────────

interface PeriodeVacances {
  label: string
  debut: string  // YYYY-MM-DD inclus
  fin: string    // YYYY-MM-DD inclus
}

const VACANCES_ZONE_A: PeriodeVacances[] = [
  // 2025-2026
  { label: 'Vacances de la Toussaint',  debut: '2025-10-18', fin: '2025-11-03' },
  { label: 'Vacances de Noël',          debut: '2025-12-20', fin: '2026-01-05' },
  { label: 'Vacances d\'hiver',         debut: '2026-02-14', fin: '2026-03-02' },
  { label: 'Vacances de printemps',     debut: '2026-04-11', fin: '2026-04-27' },
  { label: 'Vacances d\'été',           debut: '2026-07-04', fin: '2026-09-01' },
  // 2026-2027
  { label: 'Vacances de la Toussaint',  debut: '2026-10-17', fin: '2026-11-02' },
  { label: 'Vacances de Noël',          debut: '2026-12-19', fin: '2027-01-04' },
  { label: 'Vacances d\'hiver',         debut: '2027-02-13', fin: '2027-03-01' },
  { label: 'Vacances de printemps',     debut: '2027-04-10', fin: '2027-04-26' },
  { label: 'Vacances d\'été',           debut: '2027-07-03', fin: '2027-09-06' },
]

// ─── API publique ─────────────────────────────────────────────────────────────

export interface InfoJour {
  pasEcole: boolean
  raison?: string        // "Mercredi", "Week-end", "Vacances de Noël", "Fête du Travail"…
  vacances: boolean
  ferie: boolean
  labelFerie?: string
}

// ─── Vacances et fériés lus depuis l'Agenda (« Ma semaine », étape 1) ────────
// Une fois importés dans l'Agenda, ce sont eux qui font foi ; la liste écrite
// ci-dessus ne sert plus qu'en secours, avant la première lecture.
export interface PeriodeAgenda { debut: string; fin: string; label: string; ferie: boolean }
let periodesAgenda: PeriodeAgenda[] | null = null
export function definirPeriodesAgenda(p: PeriodeAgenda[] | null) { periodesAgenda = p && p.length ? p : null }

function vacancesDe(iso: string): string | undefined {
  if (periodesAgenda) return periodesAgenda.find(p => !p.ferie && iso >= p.debut && iso <= p.fin)?.label
  return VACANCES_ZONE_A.find(v => iso >= v.debut && iso <= v.fin)?.label
}
function ferieDe(iso: string): string | undefined {
  if (periodesAgenda) return periodesAgenda.find(p => p.ferie && iso >= p.debut && iso <= p.fin)?.label
  const a = Number(iso.slice(0, 4))
  return [...getJoursFeries(a), ...getJoursFeries(a - 1)].find(f => f.date === iso)?.label
}

export type TypeDeJour = 'ecole' | 'maison'
export interface InfoTypeJour {
  type: TypeDeJour
  /** Lundi à vendredi (le moment avec Maman existe ces jours-là à la maison) */
  semaine: boolean
  mercredi: boolean
  vacances?: string
  ferie?: string
}
/**
 * Type de jour, calculé sans saisie :
 *  École = lundi, mardi, jeudi, vendredi, hors vacances et fériés ;
 *  Maison = mercredi, samedi, dimanche, et tous les jours de vacances ou fériés.
 */
export function typeDeJour(date: Date): InfoTypeJour {
  const iso = toISO(date), j = date.getDay()
  const vacances = vacancesDe(iso), ferie = ferieDe(iso)
  const ecole = [1, 2, 4, 5].includes(j) && !vacances && !ferie
  return { type: ecole ? 'ecole' : 'maison', semaine: j >= 1 && j <= 5, mercredi: j === 3, vacances, ferie }
}

export function getInfoJour(date: Date): InfoJour {
  const iso = toISO(date)
  const jourSemaine = date.getDay() // 0=dim, 1=lun … 6=sam
  const annee = date.getFullYear()

  // Week-end
  if (jourSemaine === 0) return { pasEcole: true, raison: 'Dimanche', vacances: false, ferie: false }
  if (jourSemaine === 6) return { pasEcole: true, raison: 'Samedi',   vacances: false, ferie: false }

  // Jour férié
  void annee
  const ferie = ferieDe(iso)
  if (ferie) return { pasEcole: true, raison: ferie, vacances: false, ferie: true, labelFerie: ferie }

  // Vacances scolaires
  const vacance = vacancesDe(iso)
  if (vacance) return { pasEcole: true, raison: vacance, vacances: true, ferie: false }

  // Mercredi (pas d'école l'après-midi en général, mais école le matin)
  if (jourSemaine === 3) return { pasEcole: false, raison: 'Mercredi', vacances: false, ferie: false }

  return { pasEcole: false, vacances: false, ferie: false }
}

// Raccourci pour aujourd'hui et demain
export function infoAujourdhui(): InfoJour { return getInfoJour(new Date()) }
export function infoDemain(): InfoJour {
  return getInfoJour(addDays(new Date(), 1))
}

// ─── Périodes pour l'Agenda (projection : rien n'est enregistré) ─────────────

export interface PeriodeScolaire {
  type: 'periode' | 'ferie'
  label: string
  debut: string // AAAA-MM-JJ inclus
  fin: string   // AAAA-MM-JJ inclus
}

/** Vacances (zone A) et jours fériés qui recouvrent la période demandée. */
export function periodesScolaires(debut: string, fin: string): PeriodeScolaire[] {
  const resultat: PeriodeScolaire[] = VACANCES_ZONE_A
    .filter(v => v.debut <= fin && v.fin >= debut)
    .map(v => ({ type: 'periode' as const, label: v.label, debut: v.debut, fin: v.fin }))
  for (let a = Number(debut.slice(0, 4)); a <= Number(fin.slice(0, 4)); a++) {
    for (const f of getJoursFeries(a)) {
      if (f.date >= debut && f.date <= fin) resultat.push({ type: 'ferie', label: f.label, debut: f.date, fin: f.date })
    }
  }
  return resultat.sort((x, y) => x.debut.localeCompare(y.debut))
}
