import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { reviveDates } from '../../sync/dates'
import { reviveValue, tagValue } from '../../backup/backupFormat'
import { evenementService } from '../../../modules/famille/services/evenementService'
import type { EvenementFormData } from '../../../modules/famille/types/familleTypes'

// Refonte Agenda v2, étape 1 : socle de données. Base simulée en mémoire, jamais la vraie.

const BASE: EvenementFormData = {
  titre: 'Séjour à Lille', type: 'evenement', dateDebut: '2026-12-19T09:10', dateFin: '2026-12-24T18:00',
  journeeEntiere: false, recurrence: false, personnesAssociees: [], contexteMedical: false,
}

beforeEach(async () => {
  await db.open()
  await Promise.all([db.evenements.clear(), db.taches.clear()])
})

describe('Nouveaux champs des événements', () => {
  it('sont enregistrés à la création quand ils sont fournis', async () => {
    const id = await evenementService.create({
      ...BASE, theme: 'voyage', photoCadrage: { x: 40, y: 60 }, parentId: 'p1',
      routinePendant: 'masquer', estModele: true, modeleSource: 'm1', heureFin: '18:00',
    })
    const e = await db.evenements.get(id)
    expect(e).toMatchObject({
      theme: 'voyage', photoCadrage: { x: 40, y: 60 }, parentId: 'p1',
      routinePendant: 'masquer', estModele: true, modeleSource: 'm1', heureFin: '18:00',
    })
  })

  it('restent absents quand ils ne sont pas fournis (rien de nouveau dans les anciens événements)', async () => {
    const id = await evenementService.create(BASE)
    const e = (await db.evenements.get(id))!
    for (const champ of ['theme', 'photoCadrage', 'parentId', 'routinePendant', 'estModele', 'modeleSource', 'heureFin']) {
      expect(champ in e).toBe(false)
    }
  })

  it('sont pris en compte par la modification (avant : ignorés sans message)', async () => {
    const id = await evenementService.create(BASE)
    await evenementService.update(id, {
      theme: 'train', photoCadrage: { x: 10, y: 20 }, parentId: 'p2', routinePendant: 'vacances',
      estModele: true, modeleSource: 'm2', heureFin: '11:30',
    })
    expect(await db.evenements.get(id)).toMatchObject({
      theme: 'train', photoCadrage: { x: 10, y: 20 }, parentId: 'p2', routinePendant: 'vacances',
      estModele: true, modeleSource: 'm2', heureFin: '11:30',
    })
  })

  it('se retirent avec null ou une chaîne vide', async () => {
    const id = await evenementService.create({ ...BASE, theme: 'voyage', parentId: 'p1', photoCadrage: { x: 1, y: 2 }, estModele: true })
    await evenementService.update(id, { theme: '', parentId: null, photoCadrage: null, estModele: false })
    const e = (await db.evenements.get(id))!
    expect(e.theme).toBeUndefined()
    expect(e.parentId).toBeUndefined()
    expect(e.photoCadrage).toBeUndefined()
    expect(e.estModele).toBeUndefined()
  })

  it('ne sont pas touchés quand on modifie autre chose', async () => {
    const id = await evenementService.create({ ...BASE, theme: 'voyage', parentId: 'p1' })
    await evenementService.update(id, { titre: 'Séjour chez tata Nadia' })
    expect(await db.evenements.get(id)).toMatchObject({ titre: 'Séjour chez tata Nadia', theme: 'voyage', parentId: 'p1' })
  })

  it('les déplacements d\'occurrences voyagent avec la règle de récurrence', async () => {
    const regle = { frequence: 'hebdomadaire' as const, intervalle: 1, joursHebdo: [6], dateDebutRecurrence: '2026-12-05', deplacements: { '2026-12-12': '2026-12-13' } }
    const id = await evenementService.create({ ...BASE, recurrence: true, frequence: 'hebdomadaire', regleRecurrence: regle })
    expect((await db.evenements.get(id))!.regleRecurrence!.deplacements).toEqual({ '2026-12-12': '2026-12-13' })
  })
})

describe('Synchronisation : les nouvelles dates restent des chaînes AAAA-MM-JJ', () => {
  /** Ce que fait le cloud : JSON aller-retour, puis reviveDates à la récupération. */
  const allerRetour = <T extends Record<string, unknown>>(table: string, r: T) =>
    reviveDates(table, JSON.parse(JSON.stringify(r)) as T)

  it('événement : thème, parent, cadrage et déplacements reviennent à l\'identique', () => {
    const e = {
      id: 'e1', dateDebut: new Date('2026-12-19T08:10:00.000Z'), updatedAt: new Date('2026-12-03T10:00:00.000Z'),
      theme: 'voyage', parentId: 'p1', photoCadrage: { x: 40, y: 60 }, routinePendant: 'masquer', estModele: true,
      regleRecurrence: { deplacements: { '2026-12-12': '2026-12-13' }, dateDebutRecurrence: '2026-12-05' },
    }
    const r = allerRetour('evenements', e)
    expect(r.dateDebut).toBeInstanceOf(Date) // inchangé : déjà converti avant
    expect(r).toMatchObject({ theme: 'voyage', parentId: 'p1', photoCadrage: { x: 40, y: 60 }, routinePendant: 'masquer', estModele: true })
    expect(r.regleRecurrence).toEqual({ deplacements: { '2026-12-12': '2026-12-13' }, dateDebutRecurrence: '2026-12-05' })
  })

  it('tâche : occurrence reste une chaîne, échéance relative reste un nombre', () => {
    const r = allerRetour('taches', { id: 't1', occurrence: '2026-12-06', echeanceRelative: 7 })
    expect(r.occurrence).toBe('2026-12-06')
    expect(r.echeanceRelative).toBe(7)
  })

  it('course : activerLe reste une chaîne', () => {
    const r = allerRetour('coursesItems', { id: 'c1', activerLe: '2026-12-04' })
    expect(r.activerLe).toBe('2026-12-04')
  })

  it('élément d\'événement : ordre, heure de fin, responsable, filtre et recette reviennent à l\'identique', () => {
    const el = { id: 'x1', ordre: 3, heureFin: '17:00', responsable: 'Inès', filtre: 'déco', recetteId: 'r1', date: '2026-12-06' }
    expect(allerRetour('elementsEvenement', el)).toEqual(el)
  })
})

describe('Sauvegarde : les nouveaux champs survivent à l\'export et à la restauration', () => {
  it('aller-retour tagValue / reviveValue sans perte', () => {
    const e = {
      id: 'e1', dateDebut: new Date('2026-12-19T08:10:00.000Z'), theme: 'voyage', parentId: 'p1',
      photoCadrage: { x: 40, y: 60 }, regleRecurrence: { deplacements: { '2026-12-12': '2026-12-13' } },
    }
    const restaure = reviveValue(JSON.parse(JSON.stringify(tagValue(e)))) as typeof e
    expect(restaure).toEqual(e)
  })
})
