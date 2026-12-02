import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, SCHEMA_VERSION } from '../database'
import { CoursesService } from '../../../modules/cuisine/services/CoursesService'
import { evenementService } from '../../../modules/famille/services/evenementService'
import {
  CATEGORIES_EVENEMENT, MODULES_FONCTIONNELS, categorieEvenement, estDiscret,
} from '../../../shared/utils/categoriesEvenement'

// Phase 1, étape 7 : nouveaux champs facultatifs. Base simulée en mémoire, jamais la vraie.

const T0 = new Date('2026-12-01T10:00:00.000Z')

beforeEach(async () => {
  await db.open()
  await Promise.all([db.evenements.clear(), db.coursesItems.clear()])
})

describe('Catégories d\'événement', () => {
  it('déduit la catégorie des anciens types, sans rien enregistrer', () => {
    expect(categorieEvenement({ type: 'rendez_vous' })).toBe('rdv')
    expect(categorieEvenement({ type: 'medical' })).toBe('rdv')
    expect(categorieEvenement({ type: 'rappel' })).toBe('rdv')
    expect(categorieEvenement({ type: 'anniversaire' })).toBe('anniversaire')
    expect(categorieEvenement({ type: 'sortie' })).toBe('famille')
    expect(categorieEvenement({ type: 'evenement' })).toBe('famille')
  })

  it('une catégorie choisie l\'emporte sur le type', () => {
    expect(categorieEvenement({ type: 'evenement', categorie: 'ramadan' })).toBe('ramadan')
  })

  it('le Ramadan est discret par défaut, et ce choix peut être changé', () => {
    expect(estDiscret({ type: 'evenement', categorie: 'ramadan' })).toBe(true)
    expect(estDiscret({ type: 'evenement', categorie: 'ramadan', discret: false })).toBe(false)
    expect(estDiscret({ type: 'anniversaire' })).toBe(false)
  })

  it('les 8 catégories de la spec, avec Checklist et Courses comme seuls modules fonctionnels', () => {
    expect(Object.keys(CATEGORIES_EVENEMENT)).toEqual(
      ['rdv', 'deplacement', 'mariage', 'anniversaire', 'ecole', 'ramadan', 'maison', 'famille'])
    expect(CATEGORIES_EVENEMENT.rdv.modulesProposes).toEqual([])
    expect(MODULES_FONCTIONNELS).toEqual(['checklist', 'courses'])
  })
})

describe('Base de l\'appareil en version 16', () => {
  it('passe en version 16 avec les deux nouveaux index (17 avec les photos)', () => {
    expect(SCHEMA_VERSION).toBe(17)
    expect(db.verno).toBe(17)
    expect(db.evenements.schema.idxByName.categorie).toBeDefined()
    expect(db.coursesItems.schema.idxByName.evenementId).toBeDefined()
  })

  it('un événement existant, sans les nouveaux champs, se lit et se modifie sans perte', async () => {
    await db.evenements.add({
      id: 'evt-ancien', titre: 'Anniversaire Manel', type: 'anniversaire', dateDebut: T0,
      journeeEntiere: true, recurrence: true, contexteMedical: false, archive: false,
      createdAt: T0, updatedAt: T0, deviceId: 'mac',
      // champ inconnu de cette version : ne doit pas être perdu par une modification
      ...({ champFutur: 'garde-moi' } as object),
    })
    await evenementService.update('evt-ancien', { titre: 'Anniversaire de Manel' })
    const e = await db.evenements.get('evt-ancien') as unknown as Record<string, unknown>
    expect(e.titre).toBe('Anniversaire de Manel')
    expect(e.champFutur).toBe('garde-moi')
    expect(e.categorie).toBeUndefined()   // pas enregistrée tant qu'elle n'est pas choisie
  })
})

describe('Courses d\'un événement', () => {
  it('sans evenementId : liste générale, comme avant', async () => {
    const a = await CoursesService.addItem({ nom: 'Dattes' })
    const b = await CoursesService.addItem({ nom: 'dattes ' })
    expect(b).toBe(a)
    expect((await db.coursesItems.get(a))?.evenementId).toBeUndefined()
  })

  it('avec evenementId : liste à part, sans fusion avec la liste générale', async () => {
    const general = await CoursesService.addItem({ nom: 'Dattes' })
    const ramadan = await CoursesService.addItem({ nom: 'Dattes', evenementId: 'evt-ramadan' })
    expect(ramadan).not.toBe(general)
    expect(await CoursesService.addItem({ nom: 'Dattes', evenementId: 'evt-ramadan' })).toBe(ramadan)
    const duRamadan = await db.coursesItems.where('evenementId').equals('evt-ramadan').toArray()
    expect(duRamadan.map(i => i.id)).toEqual([ramadan])
  })
})
