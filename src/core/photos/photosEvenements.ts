/**
 * FAMILY OS — Photos des événements (phase 1, étape 8)
 *
 * Espace privé « evenements » dans Supabase Storage (script supabase/009).
 * Chaque photo existe en deux tailles, redimensionnées dans le navigateur :
 * 300 px pour le calendrier, 1 200 px pour la couverture. L'original n'est
 * jamais envoyé. Hors ligne, la photo attend sur l'appareil (table
 * photosEnAttente) et part au cloud au retour du réseau.
 */
import { supabase } from '../supabase/client'
import { db } from '../db/database'

import { adresseBib, estBib } from './bibliotheque'

export const ESPACE_PHOTOS = 'evenements'
export const TAILLES = { calendrier: 300, couverture: 1400 } as const
export type TaillePhoto = keyof typeof TAILLES

export interface PhotoEnAttente {
  id: string
  calendrier: Blob
  couverture: Blob
  creeLe: Date
}

/** Dimensions après réduction : le plus grand côté ramené à `max`, jamais agrandi. */
export function dimensionsCible(largeur: number, hauteur: number, max: number): { largeur: number; hauteur: number } {
  const plusGrand = Math.max(largeur, hauteur)
  if (plusGrand <= max) return { largeur, hauteur }
  const r = max / plusGrand
  return { largeur: Math.round(largeur * r), hauteur: Math.round(hauteur * r) }
}

/** Chemin d'une photo dans l'espace : un dossier par utilisatrice. */
export function cheminPhoto(userId: string, photoId: string, taille: TaillePhoto): string {
  return `${userId}/${photoId}-${TAILLES[taille]}.jpg`
}

/** Réduit une image dans le navigateur (JPEG, qualité 0,82). */
async function reduire(fichier: Blob, max: number): Promise<Blob> {
  const image = await createImageBitmap(fichier)
  const { largeur, hauteur } = dimensionsCible(image.width, image.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = largeur
  canvas.height = hauteur
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Redimensionnement impossible sur cet appareil')
  ctx.drawImage(image, 0, 0, largeur, hauteur)
  image.close()
  return new Promise((ok, ko) =>
    canvas.toBlob(b => (b ? ok(b) : ko(new Error('Redimensionnement impossible'))), 'image/jpeg', 0.82))
}

/**
 * Ajoute une photo : elle est réduite, gardée sur l'appareil, puis envoyée
 * dès que possible. Renvoie son identifiant, à ranger dans `evenement.photoId`.
 */
export async function ajouterPhoto(fichier: Blob): Promise<string> {
  const id = crypto.randomUUID()
  const [calendrier, couverture] = await Promise.all([
    reduire(fichier, TAILLES.calendrier), reduire(fichier, TAILLES.couverture),
  ])
  await db.photosEnAttente.put({ id, calendrier, couverture, creeLe: new Date() })
  envoyerPhotosEnAttente().catch(e => console.warn('[photos] envoi différé :', e))
  return id
}

/** Envoie les photos en attente. Une photo n'est retirée de l'appareil qu'une fois ses deux tailles envoyées. */
export async function envoyerPhotosEnAttente(): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0
  const enAttente = await db.photosEnAttente.toArray()
  if (!enAttente.length) return 0
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return 0
  let envoyees = 0
  for (const p of enAttente) {
    let ok = true
    for (const taille of ['calendrier', 'couverture'] as const) {
      const { error } = await supabase.storage.from(ESPACE_PHOTOS)
        .upload(cheminPhoto(session.user.id, p.id, taille), p[taille], { upsert: true, contentType: 'image/jpeg' })
      if (error) { ok = false; console.warn('[photos] envoi', p.id, taille, error.message); break }
    }
    if (ok) { await db.photosEnAttente.delete(p.id); envoyees++ }
  }
  return envoyees
}

/**
 * Adresse affichable d'une photo : celle de l'appareil si elle attend encore,
 * sinon une adresse temporaire (1 h) du cloud. `null` si elle est indisponible
 * (hors ligne, par exemple) : l'agenda affiche alors la couleur de la catégorie.
 */
export async function adressePhoto(photoId: string, taille: TaillePhoto): Promise<string | null> {
  // Photo de la bibliothèque intégrée : un fichier de l'app, jamais le cloud
  if (estBib(photoId)) return adresseBib(photoId, taille)
  if (photoId === 'sans') return null // couverture retirée volontairement (SANS_PHOTO)
  const locale = await db.photosEnAttente.get(photoId)
  if (locale) return URL.createObjectURL(locale[taille])
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return null
  const { data, error } = await supabase.storage.from(ESPACE_PHOTOS)
    .createSignedUrl(cheminPhoto(session.user.id, photoId, taille), 3600)
  return error ? null : data.signedUrl
}

/** Liste des photos du cloud (pour leur sauvegarde à part). */
export async function listerPhotosCloud(): Promise<{ nom: string; taille: number }[]> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return []
  const resultat: { nom: string; taille: number }[] = []
  for (let depart = 0; ; depart += 1000) {
    const { data, error } = await supabase.storage.from(ESPACE_PHOTOS)
      .list(session.user.id, { limit: 1000, offset: depart, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(error.message)
    resultat.push(...(data ?? []).map(f => ({ nom: f.name, taille: (f.metadata as { size?: number } | null)?.size ?? 0 })))
    if (!data || data.length < 1000) break
  }
  return resultat
}
