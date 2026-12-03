import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { THEMES_PHOTO, adresseBib, choisirPhoto, estBib, lireRef, photoPourRang, photosDuTheme, positionCadrage } from '../bibliotheque'
import { CATEGORIES_EVENEMENT } from '../../../shared/utils/categoriesEvenement'

describe('Bibliothèque de photos : références', () => {
  it('reconnaît une référence et refuse le reste', () => {
    expect(estBib('bib:cinema_02')).toBe(true)
    expect(estBib('3f2a-uuid')).toBe(false)
    expect(lireRef('bib:cinema_02')).toEqual({ theme: 'cinema', numero: 2 })
    expect(lireRef('bib:cinema_04')).toBeNull()
    expect(lireRef('bib:inconnu_01')).toBeNull()
  })
  it('adresse : miniature pour le calendrier, 720 px pour la couverture', () => {
    expect(adresseBib('bib:cinema_02', 'calendrier')).toMatch(/photos\/bib\/cinema_02-mini\.webp$/)
    expect(adresseBib('bib:cinema_02', 'couverture')).toMatch(/photos\/bib\/cinema_02\.webp$/)
  })
  it('chaque thème a ses 3 fichiers dans public/', () => {
    for (const t of Object.keys(THEMES_PHOTO)) for (const id of photosDuTheme(t)) {
      const nom = id.slice(4)
      expect(existsSync(resolve(__dirname, `../../../../public/photos/bib/${nom}.webp`)), nom).toBe(true)
      expect(existsSync(resolve(__dirname, `../../../../public/photos/bib/${nom}-mini.webp`)), nom).toBe(true)
    }
  })
  it('chaque catégorie a un thème par défaut qui existe', () => {
    for (const c of Object.values(CATEGORIES_EVENEMENT)) expect(c.theme in THEMES_PHOTO, c.libelle).toBe(true)
  })
})

describe('Attribution : la moins récemment utilisée', () => {
  const ev = (photoId: string, jour: string, deletedAt?: Date) => ({ photoId, createdAt: new Date(`${jour}T10:00:00`), deletedAt })
  it('une photo jamais utilisée passe d’abord', () => {
    expect(choisirPhoto('cinema', [ev('bib:cinema_01', '2026-11-01'), ev('bib:cinema_03', '2026-11-02')])).toBe('bib:cinema_02')
  })
  it('toutes utilisées : la plus ancienne', () => {
    expect(choisirPhoto('cinema', [ev('bib:cinema_01', '2026-11-05'), ev('bib:cinema_02', '2026-10-01'), ev('bib:cinema_03', '2026-11-02')])).toBe('bib:cinema_02')
  })
  it('compte la dernière utilisation de chaque photo', () => {
    expect(choisirPhoto('cinema', [ev('bib:cinema_01', '2026-01-01'), ev('bib:cinema_01', '2026-12-01'), ev('bib:cinema_02', '2026-06-01'), ev('bib:cinema_03', '2026-07-01')])).toBe('bib:cinema_02')
  })
  it('ignore les événements à la corbeille et les photos personnelles', () => {
    expect(choisirPhoto('cinema', [ev('bib:cinema_01', '2026-11-01', new Date()), ev('perso-1', '2026-11-01')])).toBe('bib:cinema_01')
  })
  it('thème inconnu : Rendez-vous', () => {
    expect(choisirPhoto('inexistant', [])).toBe('bib:rdv_01')
  })
})

describe('Série répétée : rotation stable', () => {
  it('1re → A, 2e → B, 3e → C, 4e → A', () => {
    expect([0, 1, 2, 3].map(r => photoPourRang('bib:nature_01', r))).toEqual(['bib:nature_01', 'bib:nature_02', 'bib:nature_03', 'bib:nature_01'])
    expect(photoPourRang('bib:nature_03', 1)).toBe('bib:nature_01')
  })
  it('une photo personnelle ne tourne jamais', () => {
    expect(photoPourRang('perso-1', 5)).toBe('perso-1')
  })
})

describe('Cadrage libre', () => {
  it('point d’intérêt en %, sinon l’ancien cadrage', () => {
    expect(positionCadrage({ x: 40.4, y: 120 }, '50% 50%')).toBe('40% 100%')
    expect(positionCadrage(undefined, '50% 15%')).toBe('50% 15%')
  })
})
