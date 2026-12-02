import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Espace photos simulé en mémoire : jamais le vrai Supabase.
const envoyes = vi.hoisted(() => ({ chemins: [] as string[], echec: false }))
vi.mock('../../supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    storage: {
      from: () => ({
        upload: async (chemin: string) => {
          if (envoyes.echec) return { error: { message: 'réseau' } }
          envoyes.chemins.push(chemin); return { error: null }
        },
      }),
    },
  },
}))

import { db } from '../../db/database'
import { cheminPhoto, dimensionsCible, envoyerPhotosEnAttente } from '../photosEvenements'
import { exportLocal } from '../../backup/backupService'

beforeEach(async () => {
  await db.open()
  await db.photosEnAttente.clear()
  envoyes.chemins = []
  envoyes.echec = false
})

describe('Photos des événements', () => {
  it('réduit le plus grand côté, sans jamais agrandir', () => {
    expect(dimensionsCible(4000, 3000, 1400)).toEqual({ largeur: 1400, hauteur: 1050 })
    expect(dimensionsCible(3000, 4000, 300)).toEqual({ largeur: 225, hauteur: 300 })
    expect(dimensionsCible(200, 100, 300)).toEqual({ largeur: 200, hauteur: 100 })
  })

  it('range chaque photo dans le dossier de l\'utilisatrice, en deux tailles', () => {
    expect(cheminPhoto('u1', 'p1', 'calendrier')).toBe('u1/p1-300.jpg')
    expect(cheminPhoto('u1', 'p1', 'couverture')).toBe('u1/p1-1400.jpg')
  })

  it('une photo en attente part au cloud puis quitte l\'appareil', async () => {
    await db.photosEnAttente.put({ id: 'p1', calendrier: new Blob(['a']), couverture: new Blob(['b']), creeLe: new Date() })
    expect(await envoyerPhotosEnAttente()).toBe(1)
    expect(envoyes.chemins).toEqual(['u1/p1-300.jpg', 'u1/p1-1400.jpg'])
    expect(await db.photosEnAttente.count()).toBe(0)
  })

  it('si l\'envoi échoue, la photo reste sur l\'appareil', async () => {
    envoyes.echec = true
    await db.photosEnAttente.put({ id: 'p2', calendrier: new Blob(['a']), couverture: new Blob(['b']), creeLe: new Date() })
    expect(await envoyerPhotosEnAttente()).toBe(0)
    expect(await db.photosEnAttente.count()).toBe(1)
  })

  it('les photos en attente ne sont pas dans la sauvegarde JSON', async () => {
    await db.photosEnAttente.put({ id: 'p3', calendrier: new Blob(['a']), couverture: new Blob(['b']), creeLe: new Date() })
    const sauvegarde = await exportLocal()
    expect(Object.keys(sauvegarde.tables)).not.toContain('photosEnAttente')
  })
})
