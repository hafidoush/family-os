import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { evenementService } from '../../../modules/famille/services/evenementService'
import { ajouterTache } from '../../evenements/ficheEvenement'
import { occurrences } from '../agendaItems'
import { couperSerie, deplacerOccurrence, origineOccurrence, regleSimple, repetitionDe, retirerOccurrence } from '../series'
import type { Evenement } from '../../../shared/types'

// Refonte Agenda v2, étape 7 : séries. Base simulée en mémoire, jamais la vraie.

const MERCREDI = '2026-12-02'
async function serie(): Promise<Evenement> {
  const id = await evenementService.create({
    titre: 'Médiathèque', type: 'sortie', dateDebut: `${MERCREDI}T14:00`, journeeEntiere: false, heureDebut: '14:00',
    recurrence: true, frequence: 'hebdomadaire', regleRecurrence: regleSimple('semaine', MERCREDI),
    personnesAssociees: [], contexteMedical: false, categorie: 'sorties', modulesActifs: ['checklist'],
  })
  return (await db.evenements.get(id))!
}

beforeEach(async () => {
  await db.open()
  await Promise.all([db.evenements.clear(), db.taches.clear()])
})

describe('Règle simple et choix « Répéter »', () => {
  it('chaque semaine, le jour du début', () => {
    expect(regleSimple('semaine', MERCREDI)).toMatchObject({ frequence: 'hebdomadaire', intervalle: 1, joursHebdo: [3] })
    expect(repetitionDe({ recurrence: true, regleRecurrence: regleSimple('2semaines', MERCREDI) })).toBe('2semaines')
  })
  it('une règle compliquée reste « personnalisée » (jamais réécrite d’office)', () => {
    expect(repetitionDe({ recurrence: true, regleRecurrence: { ...regleSimple('semaine', MERCREDI), joursHebdo: [1, 3] } })).toBe('perso')
  })
  it('anniversaire d’origine sans règle : chaque année', () => {
    expect(repetitionDe({ recurrence: true, frequence: 'annuelle' })).toBe('annee')
  })
})

describe('Déplacer ou retirer une occurrence', () => {
  it('le mercredi 9 passe au jeudi 10, les autres ne bougent pas', async () => {
    const e = await serie()
    await deplacerOccurrence(e, '2026-12-09', '2026-12-10')
    const e2 = (await db.evenements.get(e.id))!
    expect(occurrences(e2, '2026-12-01', '2026-12-20')).toEqual(['2026-12-02', '2026-12-10', '2026-12-16'])
    expect(origineOccurrence(e2, '2026-12-10')).toBe('2026-12-09')
  })
  it('un préparatif en J-1 de cette occurrence suit le déplacement', async () => {
    const e = await serie()
    const t = await ajouterTache(e.id, 'Rendre les livres', '2026-12-08', 1, '2026-12-09')
    await deplacerOccurrence(e, '2026-12-09', '2026-12-10')
    const x = (await db.taches.get(t))!
    expect(x.occurrence).toBe('2026-12-09')
    expect(new Date(x.dateEcheance!).getDate()).toBe(9)
  })
  it('retirer une occurrence, puis annuler', async () => {
    const e = await serie()
    const annuler = await retirerOccurrence(e, '2026-12-09')
    expect(occurrences((await db.evenements.get(e.id))!, '2026-12-01', '2026-12-20')).toEqual(['2026-12-02', '2026-12-16'])
    await annuler()
    expect(occurrences((await db.evenements.get(e.id))!, '2026-12-01', '2026-12-20')).toHaveLength(3)
  })
})

describe('Ce jour et les suivants', () => {
  it('coupe la série et passe les préparatifs suivants à la nouvelle', async () => {
    const e = await serie()
    const t1 = await ajouterTache(e.id, 'Avant', undefined, undefined, '2026-12-09')
    const t2 = await ajouterTache(e.id, 'Après', undefined, undefined, '2026-12-23')
    const id = await couperSerie(e, '2026-12-16', { heure: '15:00' })
    const ancienne = (await db.evenements.get(e.id))!, nouvelle = (await db.evenements.get(id))!
    expect(occurrences(ancienne, '2026-12-01', '2027-01-31')).toEqual(['2026-12-02', '2026-12-09'])
    expect(occurrences(nouvelle, '2026-12-01', '2026-12-31')).toEqual(['2026-12-16', '2026-12-23', '2026-12-30'])
    expect(nouvelle.heureDebut).toBe('15:00')
    expect((await db.taches.get(t1))!.evenementAssocie).toBe(e.id)
    expect((await db.taches.get(t2))!.evenementAssocie).toBe(id)
  })
})

describe('Préparatifs propres à chaque occurrence', () => {
  it('reprendre ceux de la dernière fois : nouvelles tâches non cochées, J-n recalculé', async () => {
    const { preparatifsPrecedents, reprendrePreparatifs } = await import('../series')
    const e = await serie()
    const t = await ajouterTache(e.id, 'Rendre les livres', '2026-12-08', 1, '2026-12-09')
    await db.taches.update(t, { statut: 'fait' })
    const prec = (await preparatifsPrecedents(e.id, '2026-12-16'))!
    expect(prec.occurrence).toBe('2026-12-09')
    const [id] = await reprendrePreparatifs(e.id, prec.taches, prec.occurrence, '2026-12-16', '2026-12-16')
    const x = (await db.taches.get(id))!
    expect(x).toMatchObject({ statut: 'a_faire', occurrence: '2026-12-16', echeanceRelative: 1 })
    expect(new Date(x.dateEcheance!).getDate()).toBe(15)
    expect((await db.taches.get(t))!.statut).toBe('fait')
  })
})

describe('Chaque mois, même jour de semaine (scénario D)', () => {
  it('« le 3e mercredi du mois » : règle, libellé et retour dans « Répéter »', async () => {
    const { regleSimple, libelleRepetition, repetitionDe } = await import('../series')
    const { occurrences } = await import('../agendaItems')
    const r = regleSimple('moisPosition', '2026-12-16')
    expect(r).toMatchObject({ frequence: 'mensuelle', typeMensuel: 'positionSemaine', positionSemaine: 3, jourDeSemaine: 3 })
    expect(libelleRepetition('moisPosition', '2026-12-16')).toBe('Le 3e mercredi du mois')
    expect(libelleRepetition('mois', '2026-12-16')).toBe('Chaque mois, le 16')
    expect(libelleRepetition('moisPosition', '2026-12-30')).toBe('Le dernier mercredi du mois')
    expect(repetitionDe({ recurrence: true, regleRecurrence: r })).toBe('moisPosition')
    const e = { id: 'b', dateDebut: new Date('2026-12-16T10:00'), recurrence: true, regleRecurrence: r } as never
    expect(occurrences(e, '2026-12-01', '2027-03-31').map((o: { date?: string } | string) => (typeof o === 'string' ? o : o.date))).toEqual(['2026-12-16', '2027-01-20', '2027-02-17', '2027-03-17'])
  })
})
