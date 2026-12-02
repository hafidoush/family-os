import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { assurerModelesJournee, blocEnCours, duree, minutes, modelesParDefaut, modifierBloc, quartDHeure, repartition, typeModele } from '../modeles'
import { definirPeriodesAgenda } from '../../../shared/utils/calendrierScolaire'

const J = (s: string) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d) }
beforeEach(async () => { await db.open(); await db.modelesJournee.clear(); definirPeriodesAgenda(null) })

describe('Modèles de journée (blocs du prototype)', () => {
  const [ecole, semaine, weekend] = modelesParDefaut()

  it('16 blocs à l\'école, 15 à la maison en semaine, 14 le week-end', () => {
    expect([ecole.blocs.length, semaine.blocs.length, weekend.blocs.length]).toEqual([16, 15, 14])
    expect(ecole.blocs[2]).toMatchObject({ debut: '08:45', fin: '11:45', famille: 'travail', titre: 'Travail' })
    expect(semaine.blocs.find(b => b.special === 'moment')?.debut).toBe('14:00')
    expect(weekend.blocs.some(b => b.special === 'moment')).toBe(false)
    expect(weekend.blocs.find(b => b.titre === 'Activité à la maison')?.debut).toBe('14:00')
  })

  it('répartition du jour d\'école : 3 h de travail, 2 h 30 de maison, 2 h pour toi', () => {
    const r = repartition(ecole.blocs)
    expect([quartDHeure(r.travail), quartDHeure(r.maison), quartDHeure(r.moi)]).toEqual(['3 h', '2 h 30', '2 h'])
  })

  it('durées et bloc en cours (le dernier court jusqu\'à minuit)', () => {
    expect(duree('08:45', '11:45')).toBe('3 h')
    expect(duree('14:15', '14:45')).toBe('30 min')
    expect(duree('11:45', '13:30')).toBe('1 h 45')
    expect(blocEnCours(ecole.blocs, minutes('10:00'))?.titre).toBe('Travail')
    expect(blocEnCours(ecole.blocs, minutes('16:20'))).toBeUndefined()   // le trou entre 16 h 15 et 16 h 30
    expect(blocEnCours(ecole.blocs, minutes('23:30'))?.titre).toBe('Au lit')
  })

  it('modèle du jour : école, maison en semaine (mercredi, vacances), maison le week-end', () => {
    expect(typeModele(J('2026-12-07'))).toBe('ecole')
    expect(typeModele(J('2026-12-09'))).toBe('maison-semaine')
    expect(typeModele(J('2026-12-13'))).toBe('maison-weekend')
    expect(typeModele(J('2026-12-22'))).toBe('maison-semaine')   // vacances de Noël (liste de secours)
  })

  it('créés une seule fois ; une modification n\'est jamais réécrite', async () => {
    expect(await assurerModelesJournee()).toBe(3)
    await modifierBloc('modele-ecole', 'ecole-03', { titre: 'Travail concentré', fin: '12:00' })
    expect(await assurerModelesJournee()).toBe(0)
    const m = await db.modelesJournee.get('modele-ecole')
    expect(m?.blocs.find(b => b.id === 'ecole-03')).toMatchObject({ titre: 'Travail concentré', fin: '12:00', famille: 'travail' })
  })
})
