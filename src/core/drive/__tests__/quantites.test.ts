import { describe, expect, it } from 'vitest'
import { convertirQuantite } from '../quantites'

// Formats tels que Leclerc les renvoie (nrContenanceTotale + sUniteMesureTotale)
const lait1L = { format: 'Brique UHT -  1L', contenance: 1, uniteMesure: 'l' }
const lait6x1L = { format: 'Bouteille - 6x1L', contenance: 6, uniteMesure: 'l' }
const tomate200g = { format: 'Tube - 200g', contenance: 0.2, uniteMesure: 'kg' }
const farine1kg = { format: 'Paquet - 1kg', contenance: 1, uniteMesure: 'kg' }

describe('convertirQuantite', () => {
  it('sans quantité → 1 article, sans question', () => {
    expect(convertirQuantite(undefined, undefined, lait1L)).toEqual({ articles: 1, doute: false })
  })

  it('« lait 2 L » + brique 1 L → 2 articles, sûr', () => {
    expect(convertirQuantite(2, 'L', lait1L)).toEqual({ articles: 2, doute: false })
  })

  it('unités différentes mais compatibles (ml → l, g → kg)', () => {
    expect(convertirQuantite(1000, 'ml', lait1L)).toEqual({ articles: 1, doute: false })
    expect(convertirQuantite(400, 'g', tomate200g)).toEqual({ articles: 2, doute: false })
  })

  it('besoin inférieur à un article → 1 article, sûr', () => {
    expect(convertirQuantite(500, 'g', farine1kg)).toEqual({ articles: 1, doute: false })
  })

  it('entre deux articles → arrondi supérieur, avec question', () => {
    const r = convertirQuantite(1.5, 'kg', farine1kg)
    expect(r.articles).toBe(2)
    expect(r.doute).toBe(true)
    expect(r.raison).toBeTruthy()
  })

  it('petit écart toléré (1,05 L pour 1 L)', () => {
    expect(convertirQuantite(1.05, 'L', lait1L)).toEqual({ articles: 1, doute: false })
  })

  it('lot 6x1L : 6 L demandés → 1 article', () => {
    expect(convertirQuantite(6, 'L', lait6x1L)).toEqual({ articles: 1, doute: false })
  })

  it('unités incompatibles (pièces vs litres) → question', () => {
    const r = convertirQuantite(500, 'g', lait1L)
    expect(r.doute).toBe(true)
    expect(r.articles).toBe(1)
  })

  it('quantité en pièces sur un article simple → même nombre, sûr', () => {
    expect(convertirQuantite(3, 'pièce(s)', tomate200g)).toEqual({ articles: 3, doute: false })
    expect(convertirQuantite(2, undefined, lait1L)).toEqual({ articles: 2, doute: false })
  })

  it('quantité en pièces sur un lot → question (2 bouteilles = 2 packs ?)', () => {
    const r = convertirQuantite(2, 'bouteille(s)', lait6x1L)
    expect(r.articles).toBe(2)
    expect(r.doute).toBe(true)
  })

  it('format Leclerc sans contenance → question', () => {
    expect(convertirQuantite(2, 'L', { format: 'Bouteille', uniteMesure: 'l' }).doute).toBe(true)
  })
})

// Formats tels qu'Intermarché les renvoie (conditionnement + volume/poidsNet)
describe('convertirQuantite — formats Intermarché', () => {
  const lait6 = { format: 'les 6 briques de 1l - 6l', contenance: 6000, uniteMesure: 'ml' }
  const oeufs12 = { format: 'la boîte de 12', contenance: undefined, uniteMesure: undefined }
  const yaourts4 = { format: 'le pack de 4 pots de 125g - 500g', contenance: 500, uniteMesure: 'g' }
  const citron = { format: 'en vrac - à partir de 140g environ (soit 1 citron)', contenance: 140, uniteMesure: 'g' }
  const pates = { format: 'le paquet de 500g', contenance: 500, uniteMesure: 'g' }

  it('lit le nombre de pièces d\'un lot', async () => {
    const { piecesParLot } = await import('../quantites')
    expect(piecesParLot(lait6.format)).toBe(6)
    expect(piecesParLot(oeufs12.format)).toBe(12)
    expect(piecesParLot(yaourts4.format)).toBe(4)
    expect(piecesParLot('Bouteille - 6x1L')).toBe(6)
    expect(piecesParLot(pates.format)).toBeNull()
    expect(piecesParLot(citron.format)).toBeNull()
  })

  it('« lait 3 L » + pack de 6 × 1 L → 1 article (moins d\'un pack)', () => {
    expect(convertirQuantite(3, 'L', lait6)).toEqual({ articles: 1, doute: false })
  })

  it('« 12 œufs » + boîte de 12 → 1 article ; « 6 œufs » → 1 article', () => {
    expect(convertirQuantite(12, undefined, oeufs12)).toEqual({ articles: 1, doute: false })
    expect(convertirQuantite(6, 'pièces', oeufs12)).toEqual({ articles: 1, doute: false })
  })

  it('« 8 yaourts » + pack de 4 → 2 articles ; « 6 yaourts » → 2 avec question', () => {
    expect(convertirQuantite(8, undefined, yaourts4)).toEqual({ articles: 2, doute: false })
    const r = convertirQuantite(6, undefined, yaourts4)
    expect(r.articles).toBe(2)
    expect(r.doute).toBe(true)
  })

  it('« 2 boîtes » d\'œufs → 2 articles (on compte des boîtes, pas des œufs)', () => {
    expect(convertirQuantite(2, 'boîtes', oeufs12)).toEqual({ articles: 2, doute: false })
  })

  it('« 3 citrons » + citron en vrac → 3 articles', () => {
    expect(convertirQuantite(3, undefined, citron)).toEqual({ articles: 3, doute: false })
  })

  it('« pâtes 1 kg » + paquet de 500 g → 2 articles', () => {
    expect(convertirQuantite(1, 'kg', pates)).toEqual({ articles: 2, doute: false })
  })
})
