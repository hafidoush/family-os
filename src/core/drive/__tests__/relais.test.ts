/**
 * Tests du relais Intermarché (relais-intermarche/familyos-intermarche.user.js)
 * sur des réponses simulées, sans aucune requête vers Intermarché.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { convertirQuantite as convertirApp } from '../quantites'
import { construireEnvoi, encoderPaquet as encoderApp, lireRetour } from '../envoiDrive'

const chemin = resolve(__dirname, '../../../../relais-intermarche/familyos-intermarche.user.js')
// Le relais s'exécute tel quel : hors navigateur, il expose seulement ses outils.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
;(globalThis as any).__FAMILYOS_RELAIS_TEST__ = true
new Function(readFileSync(chemin, 'utf8'))()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const r = (globalThis as any).FamilyOSRelais

const RETOUR = 'https://hafidoush.github.io/family-os/#/courses'

// Extrait d'une vraie réponse de recherche Intermarché (03/12/2026), raccourci
const produitLait = {
  itemId: '6315', libelle: 'Lait demi-écrémé stérilisé UHT', marque: 'Pâturages, une marque Intermarché',
  conditionnement: 'les 6 briques de 1l - 6l', prix: 6.23, stock: 27, dispoCataloguePdv: true,
  typeProduit: { code: 'PUV', value: 'Pièce avec volume', uniteByCode: 'L' }, volume: 6000, poidsNet: 6000,
  images: ['https://assets-big.cdn-mousquetaires.com/medias/x.jpg'], tracking: { code: 'abc', type: 'PREDIGGO' }, qteMaxPanier: 99,
}

describe('relais : liste reçue de Family OS', () => {
  it('lit le paquet fabriqué par Family OS', () => {
    const envoi = construireEnvoi(
      [{ coursesItemId: 'a', nom: 'Crème fraîche', articles: 2, doute: false, basique: false, coche: true }],
      RETOUR,
    )
    const lu = r.lireEnvoi(r.decoderPaquet(encoderApp(envoi)))
    expect(lu.articles).toEqual([{ id: 'a', nom: 'Crème fraîche', articles: 2, quantite: undefined, unite: undefined, itemId: undefined, libelle: undefined }])
    expect(lu.magasin).toBe('01197')
  })

  it('refuse une adresse de retour qui n\'est pas Family OS', () => {
    const base = { v: 1, cree: 'x', magasin: '01197', articles: [] }
    expect(r.lireEnvoi({ ...base, retour: 'https://exemple.com/#/courses' })).toBeNull()
    expect(r.lireEnvoi({ ...base, retour: 'javascript:alert(1)' })).toBeNull()
    expect(r.lireEnvoi({ ...base, retour: RETOUR })).not.toBeNull()
    expect(r.lireEnvoi({ ...base, retour: 'http://localhost:5199/family-os/#/courses' })).not.toBeNull()
  })

  it('borne les nombres et ignore les identifiants bizarres', () => {
    const lu = r.lireEnvoi({
      v: 1, cree: 'x', magasin: '01197', retour: RETOUR,
      articles: [{ id: 'a', nom: 'Lait', articles: 500, itemId: '../../panier' }, { id: 'b', nom: '  ' }],
    })
    expect(lu.articles).toHaveLength(1)
    expect(lu.articles[0].articles).toBe(99)
    expect(lu.articles[0].itemId).toBeUndefined()
  })
})

describe('relais : propositions', () => {
  it('transforme un produit de la recherche en proposition', () => {
    expect(r.produitVersChoix(produitLait)).toMatchObject({
      itemId: '6315', libelle: 'Lait demi-écrémé stérilisé UHT', contenance: 6000, uniteMesure: 'ml',
      disponible: true, trackingCode: 'abc', prix: 6.23,
    })
  })

  it('garde les 3 premiers disponibles', () => {
    const p = (id: string, extra = {}) => ({ ...produitLait, itemId: id, ...extra })
    const props = r.troisPropositions({ produits: [p('1', { stock: 0 }), p('2'), p('3', { dispoCataloguePdv: false }), p('4'), p('5'), p('6')] })
    expect(props.map((x: { itemId: string }) => x.itemId)).toEqual(['2', '4', '5'])
    expect(r.troisPropositions({})).toEqual([])
  })

  it('convertit les quantités comme Family OS', () => {
    const cas: [number | undefined, string | undefined, { format: string; contenance?: number; uniteMesure?: string }][] = [
      [3, 'L', { format: 'les 6 briques de 1l - 6l', contenance: 6000, uniteMesure: 'ml' }],
      [12, 'L', { format: 'les 6 briques de 1l - 6l', contenance: 6000, uniteMesure: 'ml' }],
      [12, undefined, { format: 'la boîte de 12' }],
      [6, undefined, { format: 'le pack de 4 pots de 125g - 500g', contenance: 500, uniteMesure: 'g' }],
      [2, 'boîtes', { format: 'la boîte de 12' }],
      [1, 'kg', { format: 'le paquet de 500g', contenance: 500, uniteMesure: 'g' }],
      [1.5, 'kg', { format: 'le paquet de 1kg', contenance: 1000, uniteMesure: 'g' }],
      [3, undefined, { format: 'en vrac - à partir de 140g environ (soit 1 citron)', contenance: 140, uniteMesure: 'g' }],
      [2, 'pièces', { format: 'en vrac' }],
      [250, 'ml', { format: 'le pot de 500g', contenance: 500, uniteMesure: 'g' }],
      [undefined, undefined, { format: 'x' }],
    ]
    for (const [q, u, c] of cas) {
      const app = convertirApp(q, u, c)
      expect(r.convertirQuantite(q, u, c), `${q} ${u} / ${c.format}`).toEqual({ articles: app.articles, doute: app.doute })
    }
  })
})

// Réponse simulée du panier (forme relevée dans le code du site)
function reponsePanier(items: { id: string; quantity: number }[], invalid = {}) {
  return {
    id: 'cart-1', synchronizeDateTime: '2026-12-03T19:00:00+01:00', amount: 3, itemsNumber: items.length,
    carts: [{
      catalog: 'PDV', acceptSubstitution: true, amount: 3, itemsNumber: items.length,
      seller: { id: 'ITM', name: 'Intermarché' },
      items: items.map((i) => ({ id: i.id, quantity: i.quantity, amount: 1, acceptSubstitution: true, item: { itemId: i.id, prix: 0.42, libelle: 'X' } })),
      metaData: { invalid },
    }],
  }
}

describe('relais : panier', () => {
  it('construit le « dernier panier connu » à partir d\'une réponse', () => {
    const d = r.dernierPanierDepuisReponse(reponsePanier([{ id: '218497', quantity: 2 }]))
    expect(d.synchronizeDateTime).toBe('2026-12-03T19:00:00+01:00')
    expect(d.carts[0]).toMatchObject({ catalog: 'PDV', seller: { id: 'ITM', name: 'Intermarché' } })
    expect(d.carts[0].items[0]).toMatchObject({ id: '218497', quantity: 2, price: 0.42 })
  })

  it('construit le « dernier panier connu » à partir de l\'état gardé par le site', () => {
    const etat = {
      synchronizedAt: '2026-12-02T21:50:10+01:00',
      subCarts: [{
        type: 'PDV', total: 0.84, qty: 2, acceptSubstitution: true, seller: { sellerId: 'ITM', sellerName: 'Intermarché' },
        items: { 218497: { qty: 2, total: 0.84, acceptSubstitution: true, product: { id: '218497', ean: '2834231000000', prices: { productPrice: { value: 0.42 } }, informations: { pvi: 140, poidsMinimum: 140 } } } },
      }],
    }
    const d = r.dernierPanierDepuisSite(etat)
    expect(d.carts[0].items[0]).toMatchObject({ id: '218497', quantity: 2, price: 0.42, item: { produitEan13: '2834231000000', pviIncrement: 140 } })
    expect(r.dernierPanierDepuisSite({}).carts).toEqual([])
  })

  it('repère la quantité et les problèmes d\'un article', () => {
    expect(r.etatArticle(reponsePanier([{ id: '1', quantity: 3 }]), '1')).toEqual({ quantite: 3, probleme: null })
    expect(r.etatArticle(reponsePanier([], { unavailables: [{ itemId: '1' }] }), '1')).toEqual({ quantite: 0, probleme: 'indisponible' })
    expect(r.etatArticle(reponsePanier([{ id: '1', quantity: 2 }], { partialStocks: [{ itemId: '1' }] }), '1').probleme).toBe('stock insuffisant')
  })

  it('reconnaît une vérification anti-robot', () => {
    expect(r.estVerification(403, 'text/html', '<script src="https://ct.captcha-delivery.com/c.js">')).toBe(true)
    expect(r.estVerification(403, 'application/json', '{"url":"https://geo.captcha-delivery.com/captcha/?initialCid=x"}')).toBe(true)
    expect(r.estVerification(403, 'application/json', '{"errors":[{"code":"FORBIDDEN"}]}')).toBe(false)
    expect(r.estVerification(200, 'text/html', 'datadome')).toBe(false)
  })

  it('date au format attendu par le site', () => {
    expect(r.horodatage(new Date())).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/)
  })
})

describe('relais : compte rendu renvoyé à Family OS', () => {
  it('Family OS relit ce que le relais fabrique', () => {
    const paquet = r.encoderPaquet({
      v: 1, envoi: '2026-12-03T18:00:00Z', magasin: '01197', fini: '2026-12-03T18:02:00Z',
      resultats: [{ id: 'a', statut: 'ajoute', quantite: 2, lien: r.produitVersChoix(produitLait) }],
    })
    const lu = lireRetour(JSON.parse(Buffer.from(paquet.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')))
    expect(lu?.resultats[0]).toMatchObject({ id: 'a', statut: 'ajoute', quantite: 2, lien: { itemId: '6315', uniteMesure: 'ml' } })
  })
})

describe('relais : copies à jour', () => {
  it('l\'extension Chrome et la page d\'installation ont la même version du relais', () => {
    const source = readFileSync(chemin, 'utf8')
    for (const copie of ['../../../../relais-intermarche/extension-chrome/familyos-intermarche.user.js', '../../../../public/drive/familyos-intermarche.user.js'])
      expect(readFileSync(resolve(__dirname, copie), 'utf8'), copie).toBe(source)
  })
})
