import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// ── Faux cloud en mémoire (données de test isolées, jamais la vraie base) ─────

interface Ligne { id: string; user_id: string; data: Record<string, unknown>; updated_at: string; deleted_at: string | null }

const cloud = vi.hoisted(() => {
  const tables = new Map<string, Ligne[]>()
  const requetes: Array<{ table: string; range?: [number, number]; in?: number }> = []
  const upserts: Array<{ table: string; id: string }> = []

  function query(table: string) {
    const filtres: Array<(l: Ligne) => boolean> = []
    let plage: [number, number] | undefined
    let nbIn: number | undefined
    const executer = () => {
      requetes.push({ table, range: plage, in: nbIn })
      let lignes = (tables.get(table) ?? []).filter(l => filtres.every(f => f(l)))
      lignes = [...lignes].sort((a, b) => a.id.localeCompare(b.id))
      if (plage) lignes = lignes.slice(plage[0], plage[1] + 1)
      return Promise.resolve({ data: lignes.map(l => ({ ...l })), error: null })
    }
    const q = {
      select: () => q,
      eq: (col: string, val: unknown) => { filtres.push(l => (l as unknown as Record<string, unknown>)[col] === val); return q },
      is: (col: string, val: null) => { filtres.push(l => (l as unknown as Record<string, unknown>)[col] === val); return q },
      not: (col: string) => { filtres.push(l => (l as unknown as Record<string, unknown>)[col] !== null); return q },
      in: (col: string, vals: string[]) => {
        nbIn = vals.length
        filtres.push(l => vals.includes(String(col === 'data->>recette' ? l.data.recette : (l as unknown as Record<string, unknown>)[col])))
        return q
      },
      order: () => q,
      range: (from: number, to: number) => { plage = [from, to]; return executer() },
      then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => executer().then(ok, ko),
      upsert: (ligne: Ligne) => {
        upserts.push({ table, id: ligne.id })
        const t = tables.get(table) ?? []
        tables.set(table, [...t.filter(l => l.id !== ligne.id), ligne])
        return Promise.resolve({ error: null })
      },
      update: () => ({ eq: () => ({ eq: () => Promise.resolve({ error: null }) }) }),
    }
    return q
  }

  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: (t: string) => query(t),
    channel: () => ({ on: () => ({}), subscribe: () => ({}) }),
    removeChannel: () => {},
  }
  return { tables, requetes, upserts, client }
})

vi.mock('../../supabase/client', () => ({ supabase: cloud.client }))

import { db } from '../../db/database'
import { ecrireDepuisCloud, envoyerElementsManquants, installDexieHooks, lireToutesLesPages, pullAll } from '../syncService'
import { listerCorbeille, purgerCorbeille, restaurer, supprimer } from '../../db/corbeille'
import { addToQueue, getQueue, setLastPullAt } from '../syncQueue'
import { RETIRES_DU_CATALOGUE, migrerCategoriesActivitesVersIdsStables, repairCatalogueProduits, seedAnniversaires, seedDatabase } from '../../db/seed'
import { nettoyerDoublons } from '../../db/nettoyage'
import { differences, reappliquerVersionRefusee, tableLocale, type Conflit } from '../conflits'
import { trouverOuCreerProduit } from '../../produits/ProduitService'
import { CoursesService } from '../../../modules/cuisine/services/CoursesService'
import '../../automation/rules'

const T0 = '2026-11-01T10:00:00.000Z'
const attendre = () => new Promise(r => setTimeout(r, 30))

function ligne(id: string, data: Record<string, unknown>, deleted_at: string | null = null): Ligne {
  return { id, user_id: 'u1', data: { id, updatedAt: T0, createdAt: T0, ...data }, updated_at: T0, deleted_at }
}

beforeAll(() => installDexieHooks())

beforeEach(async () => {
  cloud.tables.clear()
  cloud.requetes.length = 0
  cloud.upserts.length = 0
  db.close()
  await Dexie.delete('FamilyOS')
  await db.open()
})

describe('lecture paginée', () => {
  it('lit toutes les pages, pas seulement les 1 000 premières lignes', async () => {
    const pages: Array<[number, number]> = []
    const { data, error } = await lireToutesLesPages(async (from, to) => {
      pages.push([from, to])
      const total = 2345
      return { data: Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => from + i), error: null }
    })
    expect(error).toBeNull()
    expect(data).toHaveLength(2345)
    expect(pages).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })

  it('la récupération du cloud ramène les 2 345 ingrédients et applique (en douceur) une suppression au-delà de 1 000', async () => {
    cloud.tables.set('recettes_ingredients', Array.from({ length: 2345 }, (_, i) =>
      ligne(`ing-${String(i).padStart(4, '0')}`, { recette: 'r1', produit: 'p1', quantite: 1 })))
    await pullAll()
    expect(await db.recettesIngredients.count()).toBe(2345)

    // Une suppression faite dans le cloud sur la 1 501e ligne doit être appliquée
    const lignes = cloud.tables.get('recettes_ingredients')!
    lignes[1500] = { ...lignes[1500], deleted_at: '2026-12-02T10:00:00.000Z' }
    cloud.tables.set('recettes_ingredients', [
      ...Array.from({ length: 1200 }, (_, i) => ligne(`del-${String(i).padStart(4, '0')}`, {}, '2026-12-02T10:00:00.000Z')),
      ...lignes,
    ])
    await pullAll()
    // Suppression douce : l'ingrédient reste sur l'appareil, marqué supprimé (corbeille)
    expect((await db.recettesIngredients.get('ing-1500'))!.deletedAt).toBeInstanceOf(Date)
    expect(await db.recettesIngredients.filter(i => !i.deletedAt).count()).toBe(2344)
  })
})

describe('lecture paginée en cas de lenteur de Supabase', () => {
  it('réessaie la même page en plus petit quand le délai est dépassé', async () => {
    const total = 230
    const demandes: number[] = []
    const { data, error } = await lireToutesLesPages(async (from, to) => {
      const taille = to - from + 1
      demandes.push(taille)
      // Simule des recettes lourdes : au-delà de 100 lignes, Supabase abandonne
      if (taille > 100) return { data: null, error: { message: 'canceling statement due to statement timeout' } }
      return { data: Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => from + i), error: null }
    })
    expect(error).toBeNull()
    expect(data).toHaveLength(230)
    expect(new Set(data).size).toBe(230) // ni doublon ni trou
    expect(demandes.slice(0, 5)).toEqual([1000, 500, 250, 125, 62])
  })

  it('abandonne proprement si même 25 lignes ne passent pas', async () => {
    const { data, error } = await lireToutesLesPages(async () =>
      ({ data: null, error: { message: 'canceling statement due to statement timeout' } }))
    expect(data).toEqual([])
    expect(error?.message).toContain('timeout')
  })

  it('n\'insiste pas sur une autre erreur (table absente)', async () => {
    let appels = 0
    const { error } = await lireToutesLesPages(async () => {
      appels++
      return { data: null, error: { message: "Could not find the table 'public.sorties_personnelles'" } }
    })
    expect(error).not.toBeNull()
    expect(appels).toBe(1)
  })
})

describe('dates reçues du cloud', () => {
  it('redeviennent des Date pour les champs date-heure, et restent du texte pour les dates « AAAA-MM-JJ »', async () => {
    cloud.tables.set('evenements', [ligne('e1', { titre: 'Anniversaire', dateDebut: '2026-12-06T11:00:00.000Z' })])
    cloud.tables.set('menus', [ligne('m1', { nom: 'Semaine', dateDebut: '2026-12-07' })])
    await pullAll()
    const e = (await db.evenements.get('e1'))!
    expect(e.dateDebut).toBeInstanceOf(Date)
    expect(e.updatedAt).toBeInstanceOf(Date)
    const m = (await db.menus.get('m1')) as unknown as { dateDebut: unknown }
    expect(m.dateDebut).toBe('2026-12-07')
  })
})

describe('date de modification automatique', () => {
  it('une modification locale reçoit une nouvelle date et part au cloud', async () => {
    await db.taches.put({ id: 't1', titre: 'Cadeau', statut: 'a_faire', updatedAt: new Date(T0) } as never)
    await attendre()
    cloud.upserts.length = 0
    await db.taches.update('t1', { statut: 'fait' })
    await attendre()
    const t = (await db.taches.get('t1'))!
    expect(new Date(t.updatedAt).getTime()).toBeGreaterThan(new Date(T0).getTime())
    expect(cloud.upserts).toEqual([{ table: 'taches', id: 't1' }])
  })

  it('une écriture qui ne change rien n\'est ni re-datée ni renvoyée', async () => {
    const tache = { id: 't1', titre: 'Cadeau', statut: 'a_faire', updatedAt: new Date(T0) }
    await db.taches.put(tache as never)
    await attendre()
    cloud.upserts.length = 0
    await db.taches.put(tache as never)
    await attendre()
    expect(cloud.upserts).toHaveLength(0)
    expect(new Date((await db.taches.get('t1'))!.updatedAt).toISOString()).toBe(T0)
  })
})

describe('écritures venues du cloud', () => {
  it('ne sont ni re-datées ni renvoyées (pas d\'écho entre appareils)', async () => {
    await ecrireDepuisCloud(db.taches, () => db.taches.put({ id: 't1', titre: 'Venue du Mac', updatedAt: new Date(T0) } as never))
    await ecrireDepuisCloud(db.taches, () => db.taches.put({ id: 't1', titre: 'Modifiée sur le Mac', updatedAt: new Date(T0) } as never))
    await attendre()
    expect(cloud.upserts).toHaveLength(0)
    expect(new Date((await db.taches.get('t1'))!.updatedAt).toISOString()).toBe(T0)
  })

  it('une modification locale faite au même moment reste envoyée', async () => {
    await Promise.all([
      ecrireDepuisCloud(db.taches, () => db.taches.put({ id: 'distante', titre: 'Mac', updatedAt: new Date(T0) } as never)),
      db.evenements.put({ id: 'locale', titre: 'iPhone' } as never),
    ])
    await attendre()
    expect(cloud.upserts).toEqual([{ table: 'evenements', id: 'locale' }])
  })
})

describe('réparation des produits manquants', () => {
  it('interroge le cloud par lots de 100 identifiants', async () => {
    await db.recettesIngredients.bulkPut(Array.from({ length: 248 }, (_, i) =>
      ({ id: `i${i}`, recette: 'r1', produit: `perdu-${i}`, quantite: 1 }) as never))
    await pullAll()
    const lots = cloud.requetes.filter(r => r.table === 'produits' && r.in).map(r => r.in)
    expect(lots).toEqual([100, 100, 48])
  })
})

describe('catalogue et catégories au démarrage', () => {
  it('ajoute ce qui manque mais ne réécrit jamais un élément existant', async () => {
    await repairCatalogueProduits()
    const parmesan = (await db.produits.get('seed-prod-parmesan'))!
    expect(parmesan).toBeDefined()

    // L'utilisatrice change la catégorie d'un produit et l'icône d'une catégorie, et en archive un autre
    await db.produits.update('seed-prod-parmesan', { categorie: 'cat-prod-epicerie-salee', categorieIds: ['cat-prod-epicerie-salee'] })
    const fruits = (await db.categoriesProduits.filter(c => c.nom === 'Fruits').first())!
    await db.categoriesProduits.update(fruits.id, { icone: '🍓' })
    await db.produits.update('seed-prod-basilic', { archive: true })
    await attendre()
    cloud.upserts.length = 0

    await repairCatalogueProduits() // nouvelle ouverture de l'app

    expect((await db.produits.get('seed-prod-parmesan'))!.categorie).toBe('cat-prod-epicerie-salee')
    expect((await db.categoriesProduits.get(fruits.id))!.icone).toBe('🍓')
    expect((await db.produits.get('seed-prod-basilic'))!.archive).toBe(true)
    await attendre()
    expect(cloud.upserts).toHaveLength(0) // plus rien n'est renvoyé au cloud à chaque ouverture
  })
})

describe('corbeille', () => {
  it('une suppression est douce, apparaît dans la corbeille et part au cloud comme supprimée', async () => {
    await db.taches.put({ id: 't1', titre: 'Acheter le cadeau', statut: 'a_faire', updatedAt: new Date(T0) } as never)
    await attendre()
    await supprimer('taches', 't1')
    await attendre()
    const t = (await db.taches.get('t1'))!
    expect(t.deletedAt).toBeInstanceOf(Date)
    expect(cloud.tables.get('taches')!.find(l => l.id === 't1')!.deleted_at).not.toBeNull()
    const corbeille = await listerCorbeille()
    expect(corbeille.map(e => [e.typeLibelle, e.libelle])).toEqual([['Tâches', 'Acheter le cadeau']])
  })

  it('restaurer retire la marque, ici et dans le cloud', async () => {
    await db.taches.put({ id: 't1', titre: 'Cadeau', statut: 'a_faire', updatedAt: new Date(T0) } as never)
    await supprimer('taches', 't1')
    await attendre()
    await restaurer('taches', 't1')
    await attendre()
    const t = (await db.taches.get('t1'))! as unknown as Record<string, unknown>
    expect('deletedAt' in t).toBe(false)
    expect(t.archive).toBe(false)
    expect(cloud.tables.get('taches')!.find(l => l.id === 't1')!.deleted_at).toBeNull()
    expect(await listerCorbeille()).toHaveLength(0)
  })

  it('n\'affiche que les 30 derniers jours et ne purge jamais recettes ni produits', async () => {
    const vieux = new Date(Date.now() - 40 * 24 * 3600 * 1000)
    const recent = new Date(Date.now() - 2 * 24 * 3600 * 1000)
    await ecrireDepuisCloud(db.taches, () => db.taches.bulkPut([
      { id: 'vieille', titre: 'Vieille', deletedAt: vieux, updatedAt: vieux },
      { id: 'recente', titre: 'Récente', deletedAt: recent, updatedAt: recent },
    ] as never))
    await ecrireDepuisCloud(db.recettes, () => db.recettes.put({ id: 'r1', nom: 'Rfissa', deletedAt: vieux, updatedAt: vieux } as never))
    await ecrireDepuisCloud(db.produits, () => db.produits.put({ id: 'p1', nom: 'Curcuma', deletedAt: vieux, updatedAt: vieux } as never))

    expect((await listerCorbeille()).map(e => e.id)).toEqual(['recente'])
    cloud.upserts.length = 0
    expect(await purgerCorbeille()).toBe(1)
    expect(await db.taches.get('vieille')).toBeUndefined()
    expect(await db.taches.get('recente')).toBeDefined()
    expect(await db.recettes.get('r1')).toBeDefined()
    expect(await db.produits.get('p1')).toBeDefined()
    await attendre()
    expect(cloud.upserts).toHaveLength(0) // la purge n'envoie rien au cloud
  })

  it('une suppression venue du cloud est douce sur l\'appareil (restaurable)', async () => {
    await ecrireDepuisCloud(db.evenements, () => db.evenements.put({ id: 'e1', titre: 'Mariage', updatedAt: new Date(T0) } as never))
    cloud.tables.set('evenements', [ligne('e1', { titre: 'Mariage' }, '2026-11-20T10:00:00.000Z')])
    await pullAll()
    const e = (await db.evenements.get('e1'))!
    expect(e).toBeDefined()
    expect(e.deletedAt).toBeInstanceOf(Date)
    expect((await listerCorbeille()).map(x => x.libelle)).toEqual(['Mariage'])
  })
})

describe('envoi des éléments jamais arrivés dans le cloud', () => {
  it('envoie seulement ce qui manque (catégories d\'activités comprises depuis leurs identifiants fixes)', async () => {
    cloud.tables.set('programmes_pedagogiques', [ligne('deja-la', { titre: 'Déjà synchronisé' })])
    await ecrireDepuisCloud(db.programmesPedagogiques, () => db.programmesPedagogiques.bulkPut([
      { id: 'deja-la', titre: 'Déjà synchronisé', updatedAt: new Date(T0) },
      { id: 'aventuriers', titre: 'Les Petits Aventuriers', updatedAt: new Date(T0) },
    ] as never))
    await ecrireDepuisCloud(db.categoriesActivites, () => db.categoriesActivites.put({ id: 'cat-x', nom: 'Motricité' } as never))
    cloud.upserts.length = 0

    expect(await envoyerElementsManquants()).toBe(2)
    expect(cloud.upserts).toEqual(expect.arrayContaining([
      { table: 'programmes_pedagogiques', id: 'aventuriers' },
      { table: 'categories_activites', id: 'cat-x' },
    ]))
  })
})

describe('file d\'attente', () => {
  it('20 éléments mis en attente en même temps : aucun perdu, aucune erreur', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => addToQueue('taches', `t${i}`, 'hors ligne')))
    const file = await getQueue()
    expect(file.map(q => q.id).sort()).toEqual(Array.from({ length: 20 }, (_, i) => `t${i}`).sort())
  })
})

describe('doublons du catalogue fusionnés', () => {
  it('ne sont jamais recréés par le catalogue', async () => {
    await repairCatalogueProduits()
    for (const [retire, garde] of Object.entries(RETIRES_DU_CATALOGUE)) {
      expect(await db.produits.get(retire)).toBeUndefined()
      expect(await db.produits.get(garde)).toBeDefined()
    }
  })

  it('la remise à la corbeille part au cloud, une seule fois par appareil', async () => {
    localStorage.removeItem('family_os_retires_catalogue_envoyes_v1')
    await repairCatalogueProduits()
    // Déjà supprimés sur l'appareil mais ressuscités dans le cloud : l'état supprimé est renvoyé
    await ecrireDepuisCloud(db.produits, () => db.produits.put({ id: 'seed-prod-tomate', nom: 'Tomate', deletedAt: new Date(T0), updatedAt: new Date(T0) } as never))
    cloud.tables.set('produits', [ligne('seed-prod-tomate', { nom: 'Tomate' })])
    localStorage.removeItem('family_os_retires_catalogue_envoyes_v1')
    await repairCatalogueProduits()
    await attendre()
    expect(cloud.tables.get('produits')!.find(l => l.id === 'seed-prod-tomate')!.deleted_at).not.toBeNull()
    cloud.upserts.length = 0
    await repairCatalogueProduits()
    await attendre()
    expect(cloud.upserts.filter(u => u.id in RETIRES_DU_CATALOGUE)).toHaveLength(0)
  })

  it('recréés vivants par une ancienne version, ils sont remis à la corbeille', async () => {
    await repairCatalogueProduits()
    await db.produits.put({ id: 'seed-prod-carotte', nom: 'Carotte', type: 'consommable', categorie: 'cat-prod-legumes', archive: false, deviceId: 'seed' } as never)
    await repairCatalogueProduits()
    expect((await db.produits.get('seed-prod-carotte'))!.deletedAt).toBeInstanceOf(Date)
    expect((await db.produits.get('seed-prod-carottes'))!.deletedAt).toBeUndefined()
  })
})

describe('version de la base', () => {
  it('une instance ouverte se ferme quand une version plus récente ouvre la base', async () => {
    expect(db.isOpen()).toBe(true)
    const versionActuelle = db.verno * 10
    const plusRecente = await new Promise<IDBDatabase>((ok, ko) => {
      const req = indexedDB.open('FamilyOS', versionActuelle + 10)
      req.onsuccess = () => ok(req.result)
      req.onerror = () => ko(req.error)
      req.onblocked = () => ko(new Error('bloquée : l\'ancienne instance ne s\'est pas fermée'))
    })
    expect(db.isOpen()).toBe(false)
    plusRecente.close()
  })
})

describe('étape 5 : une seule façon de créer un produit', () => {
  it('réutilise un produit de même nom (casse, accents, pluriel) au lieu d\'en créer un', async () => {
    await db.produits.put({ id: 'seed-prod-carottes', nom: 'Carottes', type: 'consommable', categorie: 'cat-prod-legumes', archive: false } as never)
    expect((await trouverOuCreerProduit('carotte')).id).toBe('seed-prod-carottes')
    expect((await trouverOuCreerProduit('  CAROTTES ')).id).toBe('seed-prod-carottes')
    expect(await db.produits.count()).toBe(1)
  })

  it('crée avec un identifiant tiré du nom, identique sur tous les appareils', async () => {
    const p = await trouverOuCreerProduit('Pâte de tahini')
    expect(p.id).toBe('prod-pate-de-tahini')
    expect((await trouverOuCreerProduit('pâte de tahini')).id).toBe('prod-pate-de-tahini')
    expect(await db.produits.count()).toBe(1)
  })

  it('restaure un produit supprimé du même nom au lieu de le recréer', async () => {
    await db.produits.put({ id: 'prod-sumac', nom: 'Sumac', deletedAt: new Date(T0), archive: true } as never)
    const p = await trouverOuCreerProduit('Sumac')
    expect(p.id).toBe('prod-sumac')
    expect(p.deletedAt).toBeUndefined()
  })

  it('un article de courses ajouté à la main est relié à un vrai produit', async () => {
    const id1 = await CoursesService.addItem({ nom: 'Lait d\'avoine' } as never)
    const id2 = await CoursesService.addItem({ nom: 'Galettes de riz' } as never)
    await attendre(); await attendre()
    const a = (await db.coursesItems.get(id1))!, b = (await db.coursesItems.get(id2))!
    expect(a.produit).toBe('prod-lait-d-avoine')
    expect(b.produit).toBe('prod-galettes-de-riz')
    expect(await db.produits.get('')).toBeUndefined()
  })
})

describe('étape 5 : créations automatiques', () => {
  it('les anniversaires ont des identifiants fixes et ne sont jamais recréés', async () => {
    await seedAnniversaires()
    expect(await db.evenements.get('anniv-anniversaire-amel')).toBeDefined()
    const n = await db.evenements.count()
    await seedAnniversaires()
    expect(await db.evenements.count()).toBe(n)
  })

  it('un ancien anniversaire à identifiant aléatoire n\'est pas doublé', async () => {
    await db.evenements.put({ id: 'ancien-aleatoire', titre: 'Anniversaire Amel 🎂', notes: 'anniversaires_famille_v2', archive: false } as never)
    await seedAnniversaires()
    expect(await db.evenements.get('anniv-anniversaire-amel')).toBeUndefined()
    expect(await db.evenements.filter(e => String(e.titre).startsWith('Anniversaire Amel')).count()).toBe(1)
  })

  it('nouvel appareil connecté : rien n\'est créé avant la première récupération du cloud', async () => {
    await seedDatabase()
    expect(await db.membres.count()).toBe(0)
    expect(await db.pieces.count()).toBe(0)
    expect(await db.produits.count()).toBe(0)
    expect(await db.evenements.count()).toBe(0)
    // Après la première récupération, les données de départ sont créées, avec des identifiants fixes
    await setLastPullAt()
    await seedDatabase()
    expect(await db.membres.count()).toBeGreaterThan(0)
    expect(await db.pieces.get('piece-cuisine')).toBeDefined()
    expect(await db.categoriesActivites.get('cat-activite-sensoriel')).toBeDefined()
    expect(await db.produits.count()).toBeGreaterThan(1000)
    // Plus aucun produit du catalogue dans deux rayons : Ail noir et Crème de coco en Épicerie salée
    expect((await db.produits.get('seed-prod-ail noir'))!.categorie).toBe('cat-prod-epicerie-salee')
    expect((await db.produits.get('seed-prod-creme de coco'))!.categorie).toBe('cat-prod-epicerie-salee')
  }, 60000)
})

describe('étape 6 : nettoyage des doublons', () => {
  async function remplir() {
    const v2 = 'anniversaires_famille_v2'
    await db.evenements.bulkPut([
      { id: 'a1', titre: 'Anniversaire Amel 🎂', notes: v2, createdAt: new Date('2026-06-01') },
      { id: 'a2', titre: 'Anniversaire Amel 🎂', notes: v2, createdAt: new Date('2026-06-02') },
      { id: 'a3', titre: 'Anniversaire Amel 🎂', notes: v2, createdAt: new Date('2026-06-03') },
      { id: 'autre', titre: 'Dentiste', createdAt: new Date('2026-06-01') },
      { id: 'autre2', titre: 'Dentiste', createdAt: new Date('2026-06-02') },
    ] as never)
    await db.pieces.bulkPut([
      { id: 'p1', nom: 'Cuisine', scoreProprety: 100, createdAt: new Date('2026-06-01') },
      { id: 'p2', nom: 'Cuisine', scoreProprety: 50, createdAt: new Date('2026-06-02') },
      { id: 'p3', nom: 'Salon', scoreProprety: 100, createdAt: new Date('2026-06-01') },
    ] as never)
    await db.taches.bulkPut([
      { id: 't1', titre: 'Laver poubelles', moduleOrigine: 'maison', pieceAssociee: 'p2' },
      { id: 't2', titre: 'Laver poubelles', moduleOrigine: 'maison', pieceAssociee: 'p1', completeeLe: new Date('2026-11-20') },
      { id: 't3', titre: 'Plan de travail', moduleOrigine: 'maison', pieceAssociee: 'p2' },
      { id: 't4', titre: 'Appeler la crèche', moduleOrigine: 'famille' },
      { id: 't5', titre: 'Appeler la crèche', moduleOrigine: 'famille' },
    ] as never)
    await db.projetsMaison.put({ id: 'pr1', titre: 'Étagères', pieceAssociee: 'p2' } as never)
    await db.recettes.bulkPut([
      { id: 'r1', nom: 'Tajine' },
      { id: 'r2', nom: 'Supprimée hier', deletedAt: new Date(Date.now() - 86400000) },
    ] as never)
    await db.recettesIngredients.bulkPut([
      { id: 'i1', recette: 'r1', produit: 'sel', quantite: 1, unite: 'pincée', createdAt: new Date('2026-06-01') },
      { id: 'i2', recette: 'r1', produit: 'sel', quantite: 1, unite: 'pincée', createdAt: new Date('2026-06-02') },
      { id: 'i3', recette: 'r1', produit: 'sel', quantite: 2, unite: 'pincée' },
      { id: 'i4', recette: 'r-disparue', produit: 'sel', quantite: 1 },
      { id: 'i5', recette: 'r2', produit: 'sel', quantite: 1 },
    ] as never)
  }

  it('la simulation compte tout sans rien écrire', async () => {
    await remplir()
    const avant = await db.taches.toArray()
    const r = await nettoyerDoublons({ simulation: true })
    expect(r).toMatchObject({ anniversaires: 2, pieces: 1, tachesReattachees: 1, projetsReattaches: 0, tachesEnDouble: 1, ingredientsEnDouble: 1, recettesConcernees: 1, ingredientsOrphelins: 1 })
    expect(await db.taches.toArray()).toEqual(avant)
  })

  it('applique : tout à la corbeille, liens réattachés, rien d\'effacé, le reste intact', async () => {
    await remplir()
    await nettoyerDoublons({ simulation: false })
    // Anniversaires : le plus ancien gardé ; les autres événements intacts (même s'ils se ressemblent)
    expect((await db.evenements.get('a1'))!.deletedAt).toBeUndefined()
    expect((await db.evenements.get('a2'))!.deletedAt).toBeInstanceOf(Date)
    expect((await db.evenements.get('autre2'))!.deletedAt).toBeUndefined()
    // Pièces : la plus utilisée gardée (p2 : 2 tâches + 1 projet), tâches et projet réattachés
    expect((await db.pieces.get('p1'))!.deletedAt).toBeInstanceOf(Date)
    expect((await db.taches.get('t2'))!.pieceAssociee).toBe('p2')
    expect((await db.projetsMaison.get('pr1'))!.pieceAssociee).toBe('p2')
    // Tâches de ménage : la plus récemment faite est gardée ; les tâches hors ménage ne sont pas touchées
    expect((await db.taches.get('t2'))!.deletedAt).toBeUndefined()
    expect((await db.taches.get('t1'))!.deletedAt).toBeInstanceOf(Date)
    expect((await db.taches.get('t5'))!.deletedAt).toBeUndefined()
    // Ingrédients : un doublon exact retiré, la quantité différente gardée, orphelin retiré,
    // ingrédient d'une recette encore dans la corbeille protégé
    expect((await db.recettesIngredients.get('i1'))!.deletedAt).toBeUndefined()
    expect((await db.recettesIngredients.get('i2'))!.deletedAt).toBeInstanceOf(Date)
    expect((await db.recettesIngredients.get('i3'))!.deletedAt).toBeUndefined()
    expect((await db.recettesIngredients.get('i4'))!.deletedAt).toBeInstanceOf(Date)
    expect((await db.recettesIngredients.get('i5'))!.deletedAt).toBeUndefined()
    // Rien n'est effacé
    expect(await db.recettesIngredients.count()).toBe(5)
    // Une seconde fois : plus rien à faire
    const r2 = await nettoyerDoublons({ simulation: true })
    expect(r2).toMatchObject({ anniversaires: 0, pieces: 0, tachesEnDouble: 0, ingredientsEnDouble: 0, ingredientsOrphelins: 0 })
  })

  it('catégories d\'activités : identifiants fixes, les mêmes sur chaque appareil', async () => {
    await db.categoriesActivites.bulkPut([{ id: 'aleatoire-1', nom: 'Sensoriel', icone: '🪣', ordre: 1 }] as never)
    await migrerCategoriesActivitesVersIdsStables()
    expect((await db.categoriesActivites.get('cat-activite-sensoriel'))!.nom).toBe('Sensoriel')
    expect((await db.categoriesActivites.get('aleatoire-1'))!.deletedAt).toBeInstanceOf(Date)
    await migrerCategoriesActivitesVersIdsStables()
    expect(await db.categoriesActivites.filter(c => !c.deletedAt).count()).toBe(1)
  })
})

describe('étape 4 : journal des conflits', () => {
  const conflit: Conflit = {
    id: 1, table_name: 'taches', record_id: 't1',
    date_refusee: '2026-12-01T09:00:00Z', date_gardee: '2026-12-01T11:00:00Z',
    donnees_refusees: { id: 't1', titre: 'Acheter le cadeau', statut: 'fait', updatedAt: '2026-12-01T09:00:00.000Z' },
    donnees_gardees: { id: 't1', titre: 'Acheter le cadeau', statut: 'a_faire', updatedAt: '2026-12-01T11:00:00.000Z' },
    appareil: 'iphone', cree_le: '2026-12-01T11:05:00Z',
  }

  it('retrouve la table locale et les champs qui diffèrent', () => {
    expect(tableLocale('recettes_ingredients')).toBe('recettesIngredients')
    expect(differences(conflit)).toEqual([{ champ: 'statut', refuse: 'fait', garde: 'a_faire' }])
  })

  it('réappliquer la version refusée la réécrit avec une date plus récente et l\'envoie', async () => {
    await ecrireDepuisCloud(db.taches, () => db.taches.put({ ...conflit.donnees_gardees, updatedAt: new Date('2026-12-01T11:00:00Z') } as never))
    await reappliquerVersionRefusee(conflit)
    await attendre()
    const t = (await db.taches.get('t1'))!
    expect(t.statut).toBe('fait')
    expect(new Date(t.updatedAt).getTime()).toBeGreaterThan(new Date('2026-12-01T11:00:00Z').getTime())
    expect(cloud.upserts).toContainEqual({ table: 'taches', id: 't1' })
  })
})

