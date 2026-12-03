import { describe, expect, it } from 'vitest'
import type { Evenement, Tache } from '../../../shared/types'
import { aAnticiper, quandAnticiper } from '../anticiper'

let n = 0
const ev = (p: Partial<Evenement> = {}): Evenement => ({
  id: `e${n++}`, titre: 'Anniversaire de Lina', type: 'evenement', dateDebut: new Date('2026-12-12T15:00'),
  journeeEntiere: false, recurrence: false, archive: false, createdAt: new Date(), updatedAt: new Date(), ...p,
} as Evenement)
const t = (p: Partial<Tache>): Tache => ({
  id: `t${n++}`, titre: 'X', statut: 'a_faire', moduleOrigine: 'famille', recurrence: false, archive: false,
  createdAt: new Date(2026, 0, n), updatedAt: new Date(), ...p,
} as Tache)

const AUJ = '2026-12-03'

describe('À anticiper', () => {
  const anniv = ev()
  it('garde les préparatifs d’événement de demain à J+7, triés par échéance', () => {
    const l = aAnticiper([
      t({ titre: 'Gâteau', evenementAssocie: anniv.id, dateEcheance: new Date('2026-12-09T00:00') }),
      t({ titre: 'Invitations', evenementAssocie: anniv.id, dateEcheance: new Date('2026-12-04T00:00') }),
      t({ titre: 'Trop loin', evenementAssocie: anniv.id, dateEcheance: new Date('2026-12-11T00:00') }),
      t({ titre: 'Aujourd’hui', evenementAssocie: anniv.id, dateEcheance: new Date('2026-12-03T00:00') }),
      t({ titre: 'En retard', evenementAssocie: anniv.id, dateEcheance: new Date('2026-12-01T00:00') }),
      t({ titre: 'Sans date', evenementAssocie: anniv.id }),
    ], [anniv], AUJ)
    expect(l.map(x => x.tache.titre)).toEqual(['Invitations', 'Gâteau'])
  })
  it('ignore les tâches faites, hors événement, et celles d’un événement supprimé ou d’un modèle', () => {
    const suppr = ev({ deletedAt: new Date() })
    const modele = ev({ estModele: true, archive: true })
    const d = new Date('2026-12-05T00:00')
    const l = aAnticiper([
      t({ titre: 'Fait', evenementAssocie: anniv.id, dateEcheance: d, statut: 'fait' }),
      t({ titre: 'Seule', dateEcheance: d }),
      t({ titre: 'Supprimé', evenementAssocie: suppr.id, dateEcheance: d }),
      t({ titre: 'Modèle', evenementAssocie: modele.id, dateEcheance: d }),
      t({ titre: 'Archivée', evenementAssocie: anniv.id, dateEcheance: d, archive: true }),
    ], [anniv, suppr, modele], AUJ)
    expect(l).toEqual([])
  })
  it('ouvre la bonne occurrence pour un événement répété', () => {
    const cine = ev({ recurrence: true, dateDebut: new Date('2026-11-04T15:00') })
    const [x] = aAnticiper([t({ evenementAssocie: cine.id, occurrence: '2026-12-09', dateEcheance: new Date('2026-12-08T00:00') })], [cine], AUJ)
    expect(x.date).toBe('2026-12-09')
  })
  it('dit « Demain », puis le nom du jour', () => {
    expect(quandAnticiper('2026-12-04', AUJ)).toBe('Demain')
    expect(quandAnticiper('2026-12-07', AUJ)).toBe('Lundi')
    expect(quandAnticiper('2026-12-10', AUJ)).toBe('Jeudi 10')
  })
})
