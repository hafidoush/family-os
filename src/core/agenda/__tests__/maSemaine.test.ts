import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { assurerCalendrierScolaire, evenementsScolaires } from '../calendrierScolaireAgenda'
import { occurrences, projeterAgenda } from '../agendaItems'
import { definirPeriodesAgenda, getInfoJour, typeDeJour } from '../../../shared/utils/calendrierScolaire'

// « Ma semaine », étape 1 — base simulée en mémoire, jamais la vraie.
const J = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d) }

beforeEach(async () => { await db.open(); await db.evenements.clear(); definirPeriodesAgenda(null) })

describe('Import unique des vacances, fériés et sorties du mercredi', () => {
  it('ajoute tout une fois, puis rien : jamais de doublon', async () => {
    const n = await assurerCalendrierScolaire()
    expect(n).toBe(6 + 11 + 4)
    expect(await assurerCalendrierScolaire()).toBe(0)
    expect(await db.evenements.count()).toBe(21)
  })

  it('un événement supprimé ou modifié n\'est ni recréé ni réécrit', async () => {
    await assurerCalendrierScolaire()
    await db.evenements.update('sortie-mercredi-1', { titre: 'Ciné du quartier', deletedAt: undefined })
    await db.evenements.update('ferie-2027-05-08', { deletedAt: new Date() })
    expect(await assurerCalendrierScolaire()).toBe(0)
    expect((await db.evenements.get('sortie-mercredi-1'))?.titre).toBe('Ciné du quartier')
    expect((await db.evenements.get('ferie-2027-05-08'))?.deletedAt).toBeDefined()
  })

  it('les vacances et fériés sont des périodes discrètes, catégorie École', () => {
    const v = evenementsScolaires().filter(e => e.id.startsWith('vacances-') || e.id.startsWith('ferie-'))
    expect(v.every(e => e.discret && e.categorie === 'ecole')).toBe(true)
  })

  it('les sorties : 1er ciné, 2e nature, 3e médiathèque, 4e découverte, 5e libre', () => {
    const s = evenementsScolaires().filter(e => e.id.startsWith('sortie-mercredi-'))
    const mars = s.map(e => occurrences(e, '2027-03-01', '2027-03-31'))
    expect(mars).toEqual([['2027-03-03'], ['2027-03-10'], ['2027-03-17'], ['2027-03-24']])   // le 31 mars, 5e mercredi, reste libre
  })

  it('une fois importées, la projection ne double pas les vacances écrites dans le code', () => {
    const vide = { taches: [], menus: [], menuSlots: [], recettes: [], planifications: [], activites: [] }
    const items = projeterAgenda({ ...vide, evenements: evenementsScolaires() }, '2026-12-01', '2027-01-31')
    expect(items.filter(i => i.titre === 'Vacances de Noël')).toHaveLength(1)
    expect(items.filter(i => i.source === 'periode' || i.source === 'ferie')).toHaveLength(0)
  })
})

describe('Type de jour', () => {
  const agenda = () => definirPeriodesAgenda(evenementsScolaires().filter(e => e.discret).map(e => ({
    debut: `${new Date(e.dateDebut).getFullYear()}-${String(new Date(e.dateDebut).getMonth() + 1).padStart(2, '0')}-${String(new Date(e.dateDebut).getDate()).padStart(2, '0')}`,
    fin: (() => { const d = new Date(e.dateFin ?? e.dateDebut); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })(),
    label: e.titre.replace(/^Férié : /, ''), ferie: e.id.startsWith('ferie-'),
  })))

  it('école lundi, mardi, jeudi, vendredi ; maison mercredi et week-end', () => {
    agenda()
    expect(['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11'].map(d => typeDeJour(J(d)).type)).toEqual(['ecole', 'ecole', 'ecole', 'ecole'])
    expect(['2026-12-09', '2026-12-12', '2026-12-13'].map(d => typeDeJour(J(d)).type)).toEqual(['maison', 'maison', 'maison'])
    expect(typeDeJour(J('2026-12-09')).mercredi).toBe(true)
  })

  it('maison pendant les vacances et les fériés, lus depuis l\'Agenda', () => {
    agenda()
    expect(typeDeJour(J('2026-12-21'))).toMatchObject({ type: 'maison', vacances: 'Vacances de Noël', semaine: true })
    expect(typeDeJour(J('2027-05-07'))).toMatchObject({ type: 'maison', vacances: 'Pont de l’Ascension' })
    expect(typeDeJour(J('2026-11-11'))).toMatchObject({ type: 'maison', ferie: 'Armistice' })
    expect(getInfoJour(J('2027-05-07')).vacances).toBe(true)
  })

  it('un événement retiré de l\'Agenda n\'est plus un jour de vacances', () => {
    definirPeriodesAgenda([{ debut: '2026-12-19', fin: '2027-01-04', label: 'Vacances de Noël', ferie: false }])
    expect(typeDeJour(J('2027-05-07')).type).toBe('ecole')
  })
})
