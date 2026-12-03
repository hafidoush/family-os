import { describe, expect, it } from 'vitest'
import type { ElementEvenement, Evenement } from '../../../shared/types'
import { candidats, chronologie, estPeriode, suggestionsValise } from '../sejour'
import { exceptionDuJour } from '../../maSemaine/exceptions'

let n = 0
const ev = (p: Partial<Evenement>): Evenement => ({
  id: `0000000${n++}-0000-4000-8000-000000000000`, titre: 'X', type: 'evenement', dateDebut: new Date('2026-12-28T00:00'),
  journeeEntiere: true, recurrence: false, archive: false, createdAt: new Date(2026, 0, n), updatedAt: new Date(), ...p,
} as Evenement)

const lille = ev({ titre: 'Week-end à Lille en train', dateDebut: new Date('2026-12-28T09:00'), dateFin: new Date('2026-12-30T18:00') })

describe('Séjour', () => {
  it('un séjour dure plusieurs jours ; un rendez-vous, un événement répété ou discret n’en est pas un', () => {
    expect(estPeriode(lille)).toBe(true)
    expect(estPeriode(ev({}))).toBe(false)
    expect(estPeriode(ev({ dateFin: new Date('2026-12-30'), discret: true }))).toBe(false)
  })
  it('propose seulement ce qui commence pendant le séjour et n’est relié à rien', () => {
    const musee = ev({ titre: 'Musée', dateDebut: new Date('2026-12-29T10:00') })
    const avant = ev({ titre: 'Dentiste', dateDebut: new Date('2026-12-20T10:00') })
    const relie = ev({ titre: 'Resto', dateDebut: new Date('2026-12-29T20:00'), parentId: 'autre' })
    const ferie = { ...ev({ dateDebut: new Date('2026-12-29') }), id: 'ferie-2026-12-29' }
    expect(candidats(lille, [lille, musee, avant, relie, ferie]).map(e => e.titre)).toEqual(['Musée'])
  })
  it('jour par jour, trié par heure, avec le programme du séjour', () => {
    const musee = ev({ titre: 'Musée', dateDebut: new Date('2026-12-29T10:00'), journeeEntiere: false, heureDebut: '10:00', parentId: lille.id })
    const prog = [{ id: 'p', type: 'programme', texte: 'Arrivée à l’hôtel', date: '2026-12-29', time: '09:00' }] as ElementEvenement[]
    const c = chronologie(lille, [musee], prog)
    expect(c.map(j => j.jour)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30'])
    expect(c[1].moments.map(m => m.titre)).toEqual(['Arrivée à l’hôtel', 'Musée'])
  })
})

describe('Valises du séjour', () => {
  it('saison, durée, trajet, et ce qui est prévu ; chaque suggestion dit pourquoi', () => {
    const s = suggestionsValise(lille, [{ titre: 'Piscine avec les cousins' }], ['Écharpe'])
    const t = s.map(x => x.texte)
    expect(t).toContain('Manteau, bonnet, gants')
    expect(t).not.toContain('Écharpe') // déjà dans la valise
    expect(t).toContain('Tenues pour 3 jours')
    expect(t).toContain('Billets de train')
    expect(s.find(x => x.texte === 'Maillot de bain')!.raison).toBe('Piscine avec les cousins')
  })
})

describe('Ma semaine pendant une période', () => {
  it('rien par défaut ; pause ou autre modèle le temps du séjour seulement', () => {
    expect(exceptionDuJour([lille], '2026-12-29')).toBeUndefined()
    const pause = { ...lille, routinePendant: 'masquer' }
    expect(exceptionDuJour([pause], '2026-12-29')).toMatchObject({ routine: 'masquer', titre: lille.titre })
    expect(exceptionDuJour([pause], '2026-12-31')).toBeUndefined()
    expect(exceptionDuJour([{ ...lille, routinePendant: 'habituel' }], '2026-12-29')).toBeUndefined()
  })
})

describe('Valises : pas de suggestion tirée du thème photo', () => {
  it('un musée (thème par défaut « nature ») ne propose pas de chaussures de marche', () => {
    const s = suggestionsValise(lille, [{ titre: 'Musée des Beaux-Arts', theme: 'nature' }], [])
    expect(s.map(x => x.texte)).not.toContain('Chaussures de marche')
  })
})
