import { describe, expect, it } from 'vitest'
import { estMenu, filtrerIdees, filtresDes } from '../inspirations'

const l = [
  { id: '1', filtre: 'Déco' }, { id: '2', filtre: 'déco' }, { id: '3', filtre: 'Gâteau' },
  { id: '4', recetteId: 'r1', filtre: 'menu' }, { id: '5' },
]

describe('Inspirations', () => {
  it('filtres distincts, sans le menu', () => { expect(filtresDes(l)).toEqual(['Déco', 'Gâteau']) })
  it('filtrer par « déco » sans tenir compte des majuscules', () => { expect(filtrerIdees(l, 'Déco').map(x => x.id)).toEqual(['1', '2']) })
  it('le menu : les recettes liées', () => { expect(filtrerIdees(l, 'menu').map(x => x.id)).toEqual(['4']) })
  it('tout', () => { expect(filtrerIdees(l, '')).toHaveLength(5) })
  it('une recette liée est du menu même sans filtre', () => { expect(estMenu({ recetteId: 'r2' })).toBe(true) })
})
