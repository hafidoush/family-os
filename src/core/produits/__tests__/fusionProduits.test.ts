import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/database'
import { appliquerPlanFusion, lirePlan, normaliserPourFusion, type PlanFusion } from '../fusionProduits'

// Données de test isolées (base simulée en mémoire).

const T0 = new Date('2026-11-01T10:00:00.000Z')
const prod = (id: string, nom: string, extra: Record<string, unknown> = {}) =>
  ({ id, nom, type: 'consommable', categorie: '', archive: false, createdAt: T0, updatedAt: T0, ...extra })

async function remplir() {
  await db.produits.bulkPut([
    prod('seed-prod-curcuma', 'Curcuma', { categorie: 'cat-prod-epices' }),
    prod('u1', 'curcuma', { marque: 'Ducros', stockActuel: 1, frequenceAchat: 2 }),
    prod('u2', 'curcuma ', { stockActuel: 2 }),
    prod('seed-prod-oignon', 'Oignon'),
    prod('u3', 'Oignons'),
    prod('seed-prod-gorgonzola', 'Gorgonzola', { categorie: 'cat-prod-epicerie-salee' }),
    prod('essai', 'Essai 3'),
    prod('renomme', 'poivre'),
  ] as never)
  await db.recettes.bulkPut([{ id: 'r1', nom: 'Tajine', updatedAt: T0 }, { id: 'r2', nom: 'Soupe', updatedAt: T0 }] as never)
  await db.recettesIngredients.bulkPut([
    { id: 'i1', recette: 'r1', produit: 'u1', quantite: 1, unite: 'c. à café' },
    { id: 'i2', recette: 'r1', produit: 'seed-prod-curcuma', quantite: 2, unite: 'pincée' },
    { id: 'i3', recette: 'r2', produit: 'u3', quantite: 2, unite: 'pièce' },
  ] as never)
  await db.coursesItems.bulkPut([
    { id: 'c1', produit: 'u2', coche: false, categorieProduitId: 'cat-prod-epicerie-salee', dateAjout: T0, source: 'manuel' },
    { id: 'c2', produit: 'seed-prod-gorgonzola', coche: false, categorieProduitId: 'cat-prod-epicerie-salee', dateAjout: T0, source: 'manuel' },
  ] as never)
  await db.activitesProgramme.put({
    id: 'a1', programmeId: 'p1', semaineNumero: 1,
    materielNecessaire: [{ nom: 'oignon', aAcheter: true, produitId: 'u3' }], materielOptionnel: [],
  } as never)
}

const PLAN: PlanFusion = {
  format: 'family-os-plan-fusion-produits', version: 1,
  fusions: [
    { nom: 'Curcuma', garder: 'seed-prod-curcuma', absorber: ['u1', 'u2'], categorie: 'cat-prod-epices' },
    { nom: 'Oignon', garder: 'seed-prod-oignon', absorber: ['u3'], categorie: 'cat-prod-legumes' },
    { nom: 'Sel', garder: 'renomme', absorber: [], categorie: 'cat-prod-epicerie-salee' }, // renommé depuis
  ],
  rayons: [{ nom: 'Gorgonzola', id: 'seed-prod-gorgonzola', categorie: 'cat-prod-laitiers' }],
  supprimer: ['essai'],
}

beforeEach(async () => {
  db.close()
  await Dexie.delete('FamilyOS')
  await db.open()
  await remplir()
})

describe('fusion des produits', () => {
  it('normalise comme le calcul du plan', () => {
    expect(normaliserPourFusion(' Œufs  ')).toBe('oeufs')
    expect(normaliserPourFusion('Ras el-hanout')).toBe('ras el hanout')
    expect(normaliserPourFusion("Lait d'amande")).toBe('lait d amande')
  })

  it('refuse un fichier qui n\'est pas un plan', () => {
    expect(() => lirePlan('{"format":"autre"}')).toThrow()
  })

  it('la simulation calcule tout sans rien écrire', async () => {
    const avant = JSON.stringify(await db.produits.toArray())
    const r = await appliquerPlanFusion(PLAN, { simulation: true })
    expect(r).toMatchObject({ fusions: 2, produitsAbsorbes: 3, ingredients: 2, courses: 1, autresLiens: 1, rayons: 1, supprimes: 1 })
    expect(r.ignores.map(i => i.nom)).toEqual(['Sel'])
    expect(r.recettesAvecProduitEnDouble).toEqual(['Tajine']) // curcuma et Curcuma deviennent le même produit
    expect(JSON.stringify(await db.produits.toArray())).toBe(avant)
  })

  it('applique : réattache tout, met les doublons à la corbeille, n\'efface rien', async () => {
    const suspendre = vi.fn()
    const envoyer = vi.fn().mockResolvedValue(undefined)
    await appliquerPlanFusion(PLAN, { simulation: false, suspendreSync: suspendre, envoyer })

    // Ingrédients réattachés, mêmes quantités
    expect((await db.recettesIngredients.get('i1'))).toMatchObject({ produit: 'seed-prod-curcuma', quantite: 1, unite: 'c. à café' })
    expect((await db.recettesIngredients.get('i3'))!.produit).toBe('seed-prod-oignon')
    // Courses réattachées et rangées dans le nouveau rayon
    expect(await db.coursesItems.get('c1')).toMatchObject({ produit: 'seed-prod-curcuma', categorieProduitId: 'cat-prod-epices' })
    expect((await db.coursesItems.get('c2'))!.categorieProduitId).toBe('cat-prod-laitiers')
    // Matériel d'activité réattaché
    expect((await db.activitesProgramme.get('a1'))!.materielNecessaire[0].produitId).toBe('seed-prod-oignon')
    // Produit gardé enrichi (marque reprise, stocks et fréquences additionnés)
    expect(await db.produits.get('seed-prod-curcuma')).toMatchObject({ marque: 'Ducros', stockActuel: 3, frequenceAchat: 2, categorie: 'cat-prod-epices' })
    // Doublons et essai à la corbeille, jamais effacés
    for (const id of ['u1', 'u2', 'u3', 'essai']) expect((await db.produits.get(id))!.deletedAt).toBeInstanceOf(Date)
    expect(await db.produits.count()).toBe(8)
    // Rayons
    expect((await db.produits.get('seed-prod-gorgonzola'))!.categorie).toBe('cat-prod-laitiers')
    expect((await db.produits.get('seed-prod-oignon'))!.categorie).toBe('cat-prod-legumes')
    // Produit renommé depuis le plan : intact
    expect((await db.produits.get('renomme'))!.categorie).toBe('')
    // Synchronisation suspendue puis rétablie, chaque ligne modifiée envoyée
    expect(suspendre.mock.calls).toEqual([[true], [false]])
    expect(envoyer).toHaveBeenCalledWith('recettesIngredients', expect.objectContaining({ id: 'i1' }))
    expect(envoyer).toHaveBeenCalledWith('produits', expect.objectContaining({ id: 'u1', deletedAt: expect.any(Date) }))
  })

  it('appliquée deux fois, la seconde ne change plus rien', async () => {
    await appliquerPlanFusion(PLAN, { simulation: false })
    const r = await appliquerPlanFusion(PLAN, { simulation: true })
    expect(r).toMatchObject({ produitsAbsorbes: 0, ingredients: 0, courses: 0, autresLiens: 0, rayons: 0, supprimes: 0 })
  })

  it('un envoi au cloud qui échoue n\'annule pas la fusion (il est compté)', async () => {
    const envoyer = vi.fn().mockRejectedValue(new Error('réseau'))
    const r = await appliquerPlanFusion(PLAN, { simulation: false, envoyer })
    expect(r.envoisEchoues).toBeGreaterThan(0)
    expect((await db.recettesIngredients.get('i1'))!.produit).toBe('seed-prod-curcuma')
  })
})
