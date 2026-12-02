import { describe, expect, it } from 'vitest'
import type { Evenement, Menu, MenuSlot, PlanificationActivite, Tache } from '../../../shared/types'
import { itemsDuJour, occurrences, projeterAgenda, type SourcesAgenda } from '../agendaItems'
import { getInfoJour } from '../../../shared/utils/calendrierScolaire'

// Données de test : la forme réelle des 14 événements vivants (sauvegarde du 02/12), aucune vraie donnée lue.
const T0 = new Date('2026-06-01T10:00:00Z')
let n = 0
function evt(titre: string, debut: string, extra: Partial<Evenement> = {}): Evenement {
  return {
    id: `e${++n}`, titre, type: 'evenement', dateDebut: new Date(debut), journeeEntiere: true,
    recurrence: false, contexteMedical: false, archive: false, createdAt: T0, updatedAt: T0, deviceId: 't', ...extra,
  }
}
const anniv = (titre: string, debut: string, extra: Partial<Evenement> = {}) =>
  evt(titre, debut, { type: 'anniversaire', recurrence: true, frequence: 'annuelle', ...extra })

const vide: SourcesAgenda = { evenements: [], taches: [], menus: [], menuSlots: [], recettes: [], planifications: [], activites: [] }
const evenementsDe = (items: ReturnType<typeof projeterAgenda>) => items.filter(i => i.source === 'evenement')

const reels = [
  anniv('Nawfel & Manel 🎂', '2027-01-24T11:00:00'),
  anniv('Anniversaire Yasmine 🎂', '2027-05-15T10:00:00'),
  anniv('Anniversaire Eliès 🎂', '2026-07-19T10:00:00'),
  anniv('Noces de coquelicot ♥ (8 ans)', '2026-11-29T11:00:00', { description: 'mariage:2018' }),
  anniv('Anniversaire Maman 🎂', '2027-03-04T11:00:00'),
  anniv('Anniversaire Amel 🎂', '2026-12-06T11:00:00'),
  anniv('Anniversaire Rania 🎂', '2026-12-21T11:00:00'),
  anniv('Anniversaire Mimouth 🎂', '2027-02-02T11:00:00'),
  evt('Nancy', '2026-12-05T09:00:00'),
  evt('Lille', '2026-12-28T09:00:00', { dateFin: new Date('2027-01-01T18:00:00') }),
]

describe('Agenda : décembre et janvier sans doublon', () => {
  const items = projeterAgenda({ ...vide, evenements: reels }, '2026-12-01', '2027-01-31')
  const ev = evenementsDe(items)

  it('chaque anniversaire apparaît une seule fois, à sa date de cette année', () => {
    expect(ev.filter(i => i.titre.startsWith('Anniversaire Amel')).map(i => i.date)).toEqual(['2026-12-06'])
    expect(ev.filter(i => i.titre.startsWith('Anniversaire Rania')).map(i => i.date)).toEqual(['2026-12-21'])
    expect(ev.filter(i => i.titre.startsWith('Nawfel')).map(i => i.date)).toEqual(['2027-01-24'])
    expect(ev.filter(i => i.titre.includes('Mimouth'))).toEqual([])   // 2 février : hors période
  })

  it('aucune clé ni aucun couple titre + jour en double', () => {
    const cles = items.map(i => i.cle)
    expect(new Set(cles).size).toBe(cles.length)
    const couples = ev.map(i => `${i.titre}|${i.date}`)
    expect(new Set(couples).size).toBe(couples.length)
    expect(ev).toHaveLength(5)  // Nancy, Amel, Rania, Lille, Nawfel & Manel
  })

  it('un événement en double dans la base ne s\'affiche qu\'une fois', () => {
    const double = { ...reels[5], id: 'copie-amel', createdAt: new Date('2026-07-01') }
    const avec = evenementsDe(projeterAgenda({ ...vide, evenements: [...reels, double] }, '2026-12-01', '2026-12-31'))
    expect(avec.filter(i => i.titre.startsWith('Anniversaire Amel'))).toHaveLength(1)
    expect(avec.find(i => i.titre.startsWith('Anniversaire Amel'))?.sourceId).toBe(reels[5].id) // le plus ancien est gardé
  })

  it('le séjour à Lille couvre chaque jour du 28 décembre au 1er janvier', () => {
    expect(itemsDuJour(items, '2026-12-31').some(i => i.titre === 'Lille')).toBe(true)
    expect(itemsDuJour(items, '2027-01-02').some(i => i.titre === 'Lille')).toBe(false)
  })

  it('un anniversaire est daté l\'année suivante aussi (la date ne reste plus bloquée)', () => {
    const dec2027 = evenementsDe(projeterAgenda({ ...vide, evenements: reels }, '2027-12-01', '2027-12-31'))
    expect(dec2027.filter(i => i.titre.startsWith('Anniversaire Amel')).map(i => i.date)).toEqual(['2027-12-06'])
  })

  it('les noces changent de nom chaque année', () => {
    const nov = evenementsDe(projeterAgenda({ ...vide, evenements: reels }, '2027-11-01', '2027-11-30'))
    expect(nov.map(i => i.titre)).toEqual([expect.stringContaining('(9 ans)')])
  })
})

describe('Agenda : vacances et jours fériés', () => {
  const items = projeterAgenda(vide, '2026-12-01', '2027-01-31')
  it('vacances de Noël en période discrète, fériés de Noël et du jour de l\'An', () => {
    const noel = items.find(i => i.titre === 'Vacances de Noël')!
    expect(noel).toMatchObject({ source: 'periode', date: '2026-12-19', dateFin: '2027-01-04', discret: true })
    expect(items.filter(i => i.source === 'ferie').map(i => i.date)).toEqual(['2026-12-25', '2027-01-01'])
  })
  it('le calendrier scolaire lit bien la date locale (bug UTC corrigé)', () => {
    expect(getInfoJour(new Date(2027, 0, 4)).vacances).toBe(true)    // lundi 4 janvier : dernier jour des vacances
    expect(getInfoJour(new Date(2027, 0, 5)).vacances).toBe(false)   // mardi 5, minuit local : rentrée (avant : lu comme le 4)
    expect(getInfoJour(new Date(2027, 3, 5)).ferie).toBe(false)       // dimanche de Pâques n'est pas Lundi de Pâques
    expect(getInfoJour(new Date(2027, 2, 29)).labelFerie).toBe('Lundi de Pâques')
  })
})

describe('Agenda : répétitions', () => {
  it('chaque semaine, toutes les 2 semaines, chaque mois le 2e mardi', () => {
    const hebdo = evt('Piscine', '2027-01-06T10:00:00', { recurrence: true, frequence: 'hebdomadaire' })
    expect(occurrences(hebdo, '2027-01-01', '2027-01-31')).toEqual(['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'])
    const bi = evt('Atelier', '2027-01-06T10:00:00', { regleRecurrence: { frequence: 'hebdomadaire', intervalle: 2, dateDebutRecurrence: '2027-01-06' } })
    expect(occurrences(bi, '2027-01-01', '2027-01-31')).toEqual(['2027-01-06', '2027-01-20'])
    const mardi = evt('Réunion', '2027-01-12T10:00:00', {
      regleRecurrence: { frequence: 'mensuelle', intervalle: 1, typeMensuel: 'positionSemaine', positionSemaine: 2, jourDeSemaine: 2, dateDebutRecurrence: '2027-01-12' },
    })
    expect(occurrences(mardi, '2027-01-01', '2027-03-31')).toEqual(['2027-01-12', '2027-02-09', '2027-03-09'])
  })
  it('exceptions, fin de répétition et nombre maximal', () => {
    const e = evt('Cours', '2027-01-04T10:00:00', {
      regleRecurrence: { frequence: 'quotidienne', intervalle: 1, dateDebutRecurrence: '2027-01-04', dateFinRecurrence: '2027-01-08', exceptions: ['2027-01-06'] },
    })
    expect(occurrences(e, '2027-01-01', '2027-01-31')).toEqual(['2027-01-04', '2027-01-05', '2027-01-07', '2027-01-08'])
    const max = evt('Trois fois', '2027-01-04T10:00:00', { regleRecurrence: { frequence: 'quotidienne', intervalle: 1, dateDebutRecurrence: '2027-01-04', maxOccurrences: 3 } })
    expect(occurrences(max, '2027-01-01', '2027-01-31')).toHaveLength(3)
  })
  it('un événement non anniversaire répété chaque année ne remonte pas avant sa date', () => {
    const e = evt('Fête de l\'école', '2027-06-20T10:00:00', { recurrence: true, frequence: 'annuelle' })
    expect(occurrences(e, '2026-01-01', '2028-12-31')).toEqual(['2027-06-20', '2028-06-20'])
  })
})

describe('Agenda : repas, tâches, activités (lus, jamais copiés)', () => {
  const menu = (id: string, lundi: string, valide: boolean, maj: string): Menu =>
    ({ id, semaine: 1, dateDebut: lundi, valide, archive: false, createdAt: T0, updatedAt: new Date(maj), deviceId: 't' })
  const slot = (id: string, menuId: string, jour: MenuSlot['jour'], recette: string): MenuSlot =>
    ({ id, menu: menuId, jour, repas: 'diner', recette, createdAt: T0, updatedAt: T0, deviceId: 't' })

  it('un seul dîner par jour : le menu validé l\'emporte', () => {
    const items = projeterAgenda({
      ...vide,
      menus: [menu('m-brouillon', '2027-01-04', false, '2027-01-03'), menu('m-valide', '2027-01-04', true, '2027-01-02')],
      menuSlots: [slot('s1', 'm-brouillon', 'mercredi', 'r1'), slot('s2', 'm-valide', 'mercredi', 'r2')],
      recettes: [{ id: 'r1', nom: 'Pâtes' }, { id: 'r2', nom: 'Couscous' }],
    }, '2027-01-01', '2027-01-31')
    expect(items.filter(i => i.source === 'repas')).toEqual([expect.objectContaining({ date: '2027-01-06', titre: 'Couscous', sourceId: 's2' })])
  })

  it('tâches avec échéance (sauf supprimées et sous-tâches), activités sauf annulées', () => {
    const tache = (id: string, extra: Partial<Tache>): Tache => ({
      id, titre: id, statut: 'a_faire', moduleOrigine: 'dashboard', recurrence: false, archive: false,
      dateEcheance: new Date('2027-01-06T00:00:00'), createdAt: T0, updatedAt: T0, deviceId: 't', ...extra,
    })
    const planif = (id: string, statut: PlanificationActivite['statut']): PlanificationActivite =>
      ({ id, activite: 'a1', enfant: 'x', datePrevue: '2027-01-06', statut, createdAt: T0, updatedAt: T0, deviceId: 't' })
    const items = projeterAgenda({
      ...vide,
      taches: [tache('Acheter des bougies', {}), tache('supprimée', { deletedAt: T0 }), tache('sous-tâche', { parentTache: 'x' }), tache('faite', { statut: 'fait' })],
      planifications: [planif('p1', 'planifiee'), planif('p2', 'annulee')],
      activites: [{ id: 'a1', nom: 'Pâte à sel' }],
    }, '2027-01-01', '2027-01-31')
    expect(items.filter(i => i.source === 'tache').map(i => [i.titre, i.fait])).toEqual([['Acheter des bougies', false], ['faite', true]])
    expect(items.filter(i => i.source === 'activite').map(i => i.titre)).toEqual(['Pâte à sel'])
  })
})
