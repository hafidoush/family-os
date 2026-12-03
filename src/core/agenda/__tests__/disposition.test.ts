import { describe, expect, it } from 'vitest'
import { disposer } from '../disposition'

const e = (heure: string, heureFin?: string) => ({ heure, heureFin })
const resume = (l: ReturnType<typeof disposer<{ heure: string; heureFin?: string }>>) => l.map(x => `${x.i.heure}:${x.col}/${x.nb}`)

describe('Vue Semaine : événements qui se chevauchent', () => {
  it('sans chevauchement : une seule colonne chacun', () => {
    expect(resume(disposer([e('10:00', '11:00'), e('14:00')]))).toEqual(['10:00:0/1', '14:00:0/1'])
  })
  it('deux en même temps : côte à côte', () => {
    expect(resume(disposer([e('15:00', '17:00'), e('16:00')]))).toEqual(['15:00:0/2', '16:00:1/2'])
  })
  it('une colonne libérée est réutilisée dans le même groupe', () => {
    expect(resume(disposer([e('09:00', '12:00'), e('09:30', '10:00'), e('10:30', '11:00')]))).toEqual(['09:00:0/2', '09:30:1/2', '10:30:1/2'])
  })
  it('sans heure de fin : 1 h', () => {
    expect(resume(disposer([e('09:00'), e('10:00')]))).toEqual(['09:00:0/1', '10:00:0/1'])
  })
})
