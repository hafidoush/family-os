import { describe, expect, it } from 'vitest'
import type { CoursesItem, Produit } from '@shared/types'
import {
  construireEnvoi,
  decoderPaquet,
  encoderPaquet,
  estBasiquePlacard,
  lireRetour,
  preparerLignes,
  resumerRetour,
  urlEnvoi,
} from '../envoiDrive'

function item(p: Partial<CoursesItem>): CoursesItem {
  return {
    id: p.id ?? 'i1', produit: '', coche: false, source: 'manuel', dateAjout: new Date(),
    createdAt: new Date(), updatedAt: new Date(), deviceId: 'd', ...p,
  } as CoursesItem
}

function produit(p: Partial<Produit>): Produit {
  return {
    id: 'p1', nom: 'Lait', type: 'consommable', categorie: '', archive: false,
    createdAt: new Date(), updatedAt: new Date(), deviceId: 'd', ...p,
  } as Produit
}

const lienLait = {
  itemId: '6315', libelle: 'Lait demi-écrémé UHT', conditionnement: 'les 6 briques de 1l - 6l',
  contenance: 6000, uniteMesure: 'ml' as const, magasin: '01197', relieLe: '2026-12-03T10:00:00Z',
}

describe('basiques du placard', () => {
  it('reconnaît sel, poivre, huile, épices', () => {
    for (const n of ['Sel', 'sel fin', 'Poivre noir moulu', "Huile d'olive", 'Cumin', 'Ras el hanout', 'Épices'])
      expect(estBasiquePlacard(n), n).toBe(true)
  })
  it('ne confond pas avec des produits frais', () => {
    for (const n of ['Saumon', 'Selle d\'agneau', 'Poivron rouge', 'Lait', 'Citron'])
      expect(estBasiquePlacard(n), n).toBe(false)
  })
})

describe('preparerLignes', () => {
  const produits = new Map([
    ['p1', produit({ id: 'p1', nom: 'Lait', intermarche: lienLait })],
    ['p2', produit({ id: 'p2', nom: 'Sel' })],
    ['p3', produit({ id: 'p3', nom: 'Cumin', envoiDrive: true })],
    ['p4', produit({ id: 'p4', nom: 'Chips', envoiDrive: false })],
  ])

  it('ne garde que les articles à acheter (non cochés, non archivés, déjà actifs)', () => {
    const lignes = preparerLignes([
      item({ id: 'a', nom: 'Lait', produit: 'p1' }),
      item({ id: 'b', nom: 'Pain', coche: true }),
      item({ id: 'c', nom: 'Beurre', archive: true }),
      item({ id: 'd', nom: 'Gâteau', activerLe: '2026-12-20' }),
    ], produits, '2026-12-03')
    expect(lignes.map((l) => l.coursesItemId)).toEqual(['a'])
  })

  it('décoche les basiques du placard, sauf choix retenu ; retient aussi « ne pas envoyer »', () => {
    const lignes = preparerLignes([
      item({ id: 'a', nom: 'Sel', produit: 'p2' }),
      item({ id: 'b', nom: 'Cumin', produit: 'p3' }),
      item({ id: 'c', nom: 'Chips', produit: 'p4' }),
      item({ id: 'd', nom: 'Citron', quantite: 3 }),
    ], produits)
    const coche = Object.fromEntries(lignes.map((l) => [l.nom, l.coche]))
    expect(coche).toEqual({ Sel: false, Cumin: true, Chips: false, Citron: true })
    // les cochés d'abord
    expect(lignes[0].coche).toBe(true)
  })

  it('convertit la quantité pour un produit relié, et compte les pièces sinon', () => {
    const lignes = preparerLignes([
      item({ id: 'a', nom: 'Lait', produit: 'p1', quantite: 12, unite: 'L' }),
      item({ id: 'b', nom: 'Citron', quantite: 3 }),
      item({ id: 'c', nom: 'Farine', quantite: 500, unite: 'g' }),
    ], produits)
    const par = Object.fromEntries(lignes.map((l) => [l.nom, l]))
    expect(par.Lait.articles).toBe(2)
    expect(par.Lait.lien?.itemId).toBe('6315')
    expect(par.Citron.articles).toBe(3)
    expect(par.Farine.articles).toBe(1)
  })

  it('un article déjà mis au panier est proposé décoché', () => {
    const [l] = preparerLignes([item({ id: 'a', nom: 'Lait', produit: 'p1', auPanierDrive: { le: '2026-12-02T10:00:00Z', quantite: 1 } })], produits)
    expect(l.coche).toBe(false)
    expect(l.dejaAuPanier?.quantite).toBe(1)
  })
})

describe('paquet envoyé au relais', () => {
  it('aller-retour avec accents et emoji, sans caractères interdits dans une adresse', () => {
    const v = { nom: 'Crème fraîche épaisse 🥛', n: 3 }
    const t = encoderPaquet(v)
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(decoderPaquet(t)).toEqual(v)
  })

  it('n\'envoie que les lignes cochées, avec l\'article relié s\'il existe', () => {
    const produits = new Map([['p1', produit({ id: 'p1', nom: 'Lait', intermarche: lienLait })]])
    const lignes = preparerLignes([
      item({ id: 'a', nom: 'Lait', produit: 'p1', quantite: 2, unite: 'L' }),
      item({ id: 'b', nom: 'Sel' }),
      item({ id: 'c', nom: 'Citron', quantite: 3 }),
    ], produits)
    const envoi = construireEnvoi(lignes, 'https://hafidoush.github.io/family-os/#/courses', new Date('2026-12-03T18:00:00Z'))
    expect(envoi.articles).toEqual([
      { id: 'c', nom: 'Citron', articles: 3, quantite: 3 },
      { id: 'a', nom: 'Lait', articles: 1, quantite: 2, unite: 'L', itemId: '6315', libelle: 'Lait demi-écrémé UHT' },
    ])
    const url = urlEnvoi(envoi)
    expect(url.startsWith('https://www.intermarche.com/#familyos-drive=')).toBe(true)
    expect(decoderPaquet(url.split('=')[1])).toEqual(envoi)
  })
})

describe('compte rendu du relais', () => {
  it('lit un compte rendu valide et le résume', () => {
    const r = lireRetour({
      v: 1, envoi: '2026-12-03T18:00:00Z', magasin: '01197', fini: '2026-12-03T18:02:00Z',
      resultats: [
        { id: 'a', statut: 'ajoute', quantite: 2 },
        { id: 'b', statut: 'a_relier', message: 'introuvable' },
        { id: 'c', statut: 'indisponible' },
        { id: 'd', statut: 'ajoute', quantite: 1, lien: { itemId: '218497', libelle: 'Citrons JAUNES', uniteMesure: 'g', contenance: 140, image: 'https://x/y.jpg' } },
      ],
    })
    expect(r).not.toBeNull()
    expect(r!.resultats[3].lien?.libelle).toBe('Citrons JAUNES')
    const j = resumerRetour(r!, new Map([['a', 'Lait']]))
    expect([j.ajoutes, j.aRelier, j.indisponibles, j.erreurs]).toEqual([2, 1, 1, 0])
    expect(j.details[0].nom).toBe('Lait')
  })

  it('ignore ce qui est inattendu ou douteux', () => {
    expect(lireRetour(null)).toBeNull()
    expect(lireRetour({ v: 2, envoi: 'x', resultats: [] })).toBeNull()
    const r = lireRetour({
      v: 1, envoi: 'e', resultats: [
        { id: 'a', statut: 'supprimer' },
        { id: 'b', statut: 'ajoute', quantite: 5000, lien: { itemId: '../x', libelle: 'Piège' } },
        { id: 'c', statut: 'ajoute', quantite: 1, lien: { itemId: '12', libelle: 'Ok', image: 'javascript:alert(1)' } },
      ],
    })!
    expect(r.resultats.map((x) => x.id)).toEqual(['b', 'c'])
    expect(r.resultats[0].quantite).toBe(99)
    expect(r.resultats[0].lien).toBeUndefined()
    expect(r.resultats[1].lien?.image).toBeUndefined()
  })
})
