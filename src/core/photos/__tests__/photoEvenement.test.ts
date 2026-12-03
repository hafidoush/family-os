import { describe, expect, it } from 'vitest'
import { SANS_PHOTO, photoAffichee } from '../photoEvenement'

const e = (p: Record<string, unknown>) => ({ id: 'abc-123', titre: 'X', type: 'evenement', ...p }) as never

describe('Photo affichée (rien n’est écrit)', () => {
  it('garde la photo choisie', () => {
    expect(photoAffichee(e({ photoId: 'bib:cinema_02' }))).toBe('bib:cinema_02')
    expect(photoAffichee(e({ photoId: 'perso-1' }))).toBe('perso-1')
  })
  it('« Sans couverture » reste sans photo', () => {
    expect(photoAffichee(e({ photoId: SANS_PHOTO }))).toBeUndefined()
  })
  it('ancien événement : photo du thème deviné du titre, toujours la même', () => {
    const a = photoAffichee(e({ titre: 'Anniversaire Amel 🎂', type: 'anniversaire' }))
    expect(a).toMatch(/^bib:anniversaire_0[1-3]$/)
    expect(photoAffichee(e({ titre: 'Anniversaire Amel 🎂', type: 'anniversaire' }))).toBe(a)
    expect(photoAffichee(e({ titre: 'Sortie au cinéma', categorie: 'famille' }))).toMatch(/^bib:cinema_/)
    expect(photoAffichee(e({ titre: 'Réunion', categorie: 'famille' }))).toMatch(/^bib:famille_/)
  })
  it('vacances, fériés et événements discrets : pas de photo', () => {
    expect(photoAffichee(e({ id: 'vacances-2026-noel' }))).toBeUndefined()
    expect(photoAffichee(e({ discret: true }))).toBeUndefined()
  })
})
