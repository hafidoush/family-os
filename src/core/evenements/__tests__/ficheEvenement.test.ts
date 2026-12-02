import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { newEntity } from '../../db/helpers'
import { TacheService } from '../../../modules/maison/services/TacheService'
import { CoursesService } from '../../../modules/cuisine/services/CoursesService'
import { evenementService } from '../../../modules/famille/services/evenementService'
import {
  activerModule, ajouterCourseEvenement, ajouterTacheChecklist, coursesDeLEvenement, estComplet,
  modulesAffiches, modulesAjoutables, prochaineAction, progression, supprimerEvenement, tachesDeLEvenement,
} from '../ficheEvenement'
import type { Evenement, Produit } from '../../../shared/types'

// Phase 3 : base simulée en mémoire, jamais la vraie.

async function creerEvenement(extra: Partial<Parameters<typeof evenementService.create>[0]> = {}): Promise<Evenement> {
  const id = await evenementService.create({
    titre: 'Anniversaire Nawfel & Manel', type: 'anniversaire', dateDebut: '2027-01-24T00:00', journeeEntiere: true,
    recurrence: false, personnesAssociees: [], contexteMedical: false, ...extra,
  })
  return (await db.evenements.get(id))!
}

/** Ce que montre la liste centrale « À faire » (même filtre que l'écran). */
const listeCentrale = () => db.taches.filter(t => !t.deletedAt && !t.archive && t.moduleOrigine !== 'maison' && !t.parentTache).toArray()
/** Ce que montre la vraie liste de courses. */
const listeCourses = () => db.coursesItems.filter(i => !i.deletedAt && !i.archive).toArray()

beforeEach(async () => {
  await db.open()
  await Promise.all([db.evenements.clear(), db.taches.clear(), db.coursesItems.clear(), db.produits.clear()])
})

describe('Fiche événement : deux niveaux', () => {
  it('un rendez-vous sans photo ni module reste léger ; sinon la fiche est complète', async () => {
    const rdv = await creerEvenement({ titre: 'Dentiste', type: 'rendez_vous', categorie: 'rdv' })
    expect(estComplet(rdv)).toBe(false)
    expect(estComplet({ ...rdv, modulesActifs: ['checklist'] })).toBe(true)
    expect(estComplet(await creerEvenement())).toBe(true)
  })

  it('seuls Checklist et Courses peuvent être activés ou affichés', async () => {
    const e = await creerEvenement()
    expect(modulesAjoutables(e)).toEqual(['checklist', 'courses'])
    expect(modulesAffiches({ modulesActifs: ['budget', 'checklist', 'invites'] })).toEqual(['checklist'])
    await expect(activerModule(e, 'budget')).rejects.toThrow()
    await activerModule(e, 'courses')
    expect((await db.evenements.get(e.id))?.modulesActifs).toEqual(['courses'])
  })
})

describe('Checklist = tâches de la liste centrale (dans les deux sens)', () => {
  it('une tâche ajoutée dans la fiche apparaît dans « À faire »', async () => {
    const e = await creerEvenement()
    const id = await ajouterTacheChecklist(e.id, 'Commander le gâteau')
    expect((await listeCentrale()).map(t => t.id)).toContain(id)
    expect((await db.taches.get(id))).toMatchObject({ evenementAssocie: e.id, origineType: 'evenement' })
  })

  it('cochée dans la fiche → cochée dans « À faire », et inversement', async () => {
    const e = await creerEvenement()
    const id = await ajouterTacheChecklist(e.id, 'Envoyer les invitations')
    await TacheService.completerTache(id)                       // depuis la fiche
    expect((await listeCentrale()).find(t => t.id === id)?.statut).toBe('fait')
    await TacheService.rouvrir(id)                               // depuis « À faire »
    expect((await tachesDeLEvenement(e.id))[0].statut).toBe('a_faire')
  })
})

describe('Courses = la vraie liste de courses', () => {
  it('un article de la fiche est dans la vraie liste, relié au produit du catalogue', async () => {
    const e = await creerEvenement()
    const produit = newEntity<Produit>({ nom: 'Bougies', type: 'consommable', categorie: 'cat-fete', archive: false })
    await db.produits.add(produit)
    const id = await ajouterCourseEvenement(e.id, 'bougie')
    const item = (await listeCourses()).find(i => i.id === id)!
    expect(item).toMatchObject({ produit: produit.id, evenementId: e.id })
    expect(await db.produits.count()).toBe(1)   // aucun produit créé
  })

  it('cochée dans la fiche → cochée dans la liste, et inversement', async () => {
    const e = await creerEvenement()
    const id = await ajouterCourseEvenement(e.id, 'Ballons')
    await CoursesService.toggleCoche(id)
    expect((await listeCourses()).find(i => i.id === id)?.coche).toBe(true)
    await CoursesService.toggleCoche(id)
    expect((await coursesDeLEvenement(e.id))[0].coche).toBe(false)
  })

  it('pas de doublon dans l\'événement ; la liste générale reste séparée', async () => {
    const e = await creerEvenement()
    const a = await ajouterCourseEvenement(e.id, 'Ballons')
    expect(await ajouterCourseEvenement(e.id, 'Ballons')).toBe(a)
    const general = await CoursesService.addItem({ nom: 'Ballons' })
    expect(general).not.toBe(a)
    expect(await coursesDeLEvenement(e.id)).toHaveLength(1)
  })
})

describe('Progression, prochaine action, suppression', () => {
  it('la progression ne compte que les tâches et les courses', async () => {
    const e = await creerEvenement()
    const t1 = await ajouterTacheChecklist(e.id, 'Gâteau')
    await ajouterTacheChecklist(e.id, 'Invitations')
    const c = await ajouterCourseEvenement(e.id, 'Bougies')
    await TacheService.completerTache(t1)
    await CoursesService.toggleCoche(c)
    expect(progression(await tachesDeLEvenement(e.id), await coursesDeLEvenement(e.id))).toEqual({ faits: 2, total: 3 })
  })

  it('prochaine action : la tâche la plus urgente, sinon la première course', () => {
    const d = (s: string) => new Date(s)
    expect(prochaineAction([
      { titre: 'Sans date', statut: 'a_faire', createdAt: d('2026-12-01') },
      { titre: 'Urgent', statut: 'a_faire', dateEcheance: d('2027-01-10'), createdAt: d('2026-12-02') },
      { titre: 'Fait', statut: 'fait', dateEcheance: d('2027-01-01'), createdAt: d('2026-12-01') },
    ], [])).toBe('Urgent')
    expect(prochaineAction([], [{ nom: 'Bougies', coche: true }, { nom: 'Ballons', coche: false }])).toBe('Acheter : Ballons')
    expect(prochaineAction([], [])).toBeNull()
  })

  it('supprimer l\'événement : corbeille, tâches archivées, courses non achetées retirées, achats gardés', async () => {
    const e = await creerEvenement()
    await ajouterTacheChecklist(e.id, 'Gâteau')
    const nonAchete = await ajouterCourseEvenement(e.id, 'Ballons')
    const achete = await ajouterCourseEvenement(e.id, 'Bougies')
    await CoursesService.toggleCoche(achete)
    await supprimerEvenement(e.id)
    expect((await db.evenements.get(e.id))?.deletedAt).toBeDefined()
    expect(await listeCentrale()).toHaveLength(0)
    expect((await db.coursesItems.get(nonAchete))?.deletedAt).toBeDefined()
    expect((await db.coursesItems.get(achete))?.deletedAt).toBeUndefined()
  })
})
