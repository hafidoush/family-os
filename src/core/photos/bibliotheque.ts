/**
 * FAMILY OS — Bibliothèque de photos intégrée (refonte Agenda v2, étape 3)
 *
 * Fichiers statiques de l'app (public/photos/bib/), jamais dans Supabase.
 * Un événement n'enregistre qu'une référence stable dans `photoId` :
 * « bib:cinema_02 ». Un numéro n'est jamais réutilisé pour une autre image.
 *
 * Les photos personnelles ne passent pas par ici (photosEvenements.ts) et ne
 * sont jamais remplacées automatiquement : l'attribution n'agit que si
 * `photoId` est vide à la création.
 *
 * Une ancienne version de l'app qui lit « bib:… » ne trouve pas le fichier
 * dans le cloud et affiche la couleur de la catégorie, sans erreur.
 */
import type { TaillePhoto } from './photosEvenements'

/** Thèmes disponibles (3 photos chacun) et leur nom affiché. */
export const THEMES_PHOTO: Record<string, string> = {
  anniversaire: 'Anniversaire', bibliotheque: 'Bibliothèque', cinema: 'Cinéma', cosy: 'Cosy',
  couple: 'Moment à deux', creatif: 'Activités créatives', famille: 'Famille', mariage: 'Mariage & fête',
  musee: 'Musée', nature: 'Nature', ramadan: 'Ramadan', rdv: 'Rendez-vous', sante: 'Santé',
  spectacle: 'Spectacle', train: 'Train', voyage: 'Voyage',
}
export const PHOTOS_PAR_THEME = 3

const REF = /^bib:([a-z]+)_(\d{2})$/

export const estBib = (photoId: string | undefined | null): photoId is string => !!photoId && photoId.startsWith('bib:')

/** Thème et numéro d'une référence valide, sinon null. */
export function lireRef(photoId: string): { theme: string; numero: number } | null {
  const m = REF.exec(photoId)
  if (!m || !(m[1] in THEMES_PHOTO)) return null
  const numero = Number(m[2])
  return numero >= 1 && numero <= PHOTOS_PAR_THEME ? { theme: m[1], numero } : null
}

const ref = (theme: string, numero: number) => `bib:${theme}_${String(numero).padStart(2, '0')}`

/** Les 3 références d'un thème (thème inconnu : celles de « Rendez-vous »). */
export function photosDuTheme(theme: string): string[] {
  const t = theme in THEMES_PHOTO ? theme : 'rdv'
  return Array.from({ length: PHOTOS_PAR_THEME }, (_, i) => ref(t, i + 1))
}

/** Adresse du fichier : miniature dans le calendrier, 720 px pour la couverture. */
export function adresseBib(photoId: string, taille: TaillePhoto): string | null {
  const r = lireRef(photoId)
  if (!r) return null
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/'
  return `${base}photos/bib/${r.theme}_${String(r.numero).padStart(2, '0')}${taille === 'calendrier' ? '-mini' : ''}.webp`
}

/**
 * Photo du thème utilisée le moins récemment par un événement existant
 * (jamais utilisée d'abord, puis la plus ancienne ; à égalité, la plus petite).
 */
export function choisirPhoto(theme: string, evenements: { photoId?: string; createdAt?: Date | string; deletedAt?: unknown }[]): string {
  const candidates = photosDuTheme(theme)
  const derniere = new Map<string, number>(candidates.map(c => [c, -Infinity]))
  for (const e of evenements) {
    if (e.deletedAt || !e.photoId || !derniere.has(e.photoId)) continue
    const t = e.createdAt ? +new Date(e.createdAt) : 0
    if (t > derniere.get(e.photoId)!) derniere.set(e.photoId, t)
  }
  return candidates.reduce((meilleure, c) => (derniere.get(c)! < derniere.get(meilleure)! ? c : meilleure))
}

/**
 * Série répétée : rotation stable sur le rang de l'occurrence
 * (1re → la photo enregistrée, 2e → la suivante du thème, etc.).
 */
export function photoPourRang(photoId: string | undefined, rang: number): string | undefined {
  if (!estBib(photoId) || rang <= 0) return photoId
  const r = lireRef(photoId)
  if (!r) return photoId
  return ref(r.theme, ((r.numero - 1 + rang) % PHOTOS_PAR_THEME) + 1)
}

/** Point d'intérêt (photoCadrage, en %) ou ancien cadrage haut/centre/bas. */
export function positionCadrage(cadrage: { x: number; y: number } | undefined, ancien: string): string {
  if (!cadrage) return ancien
  const borne = (v: number) => Math.min(100, Math.max(0, Math.round(v)))
  return `${borne(cadrage.x)}% ${borne(cadrage.y)}%`
}
