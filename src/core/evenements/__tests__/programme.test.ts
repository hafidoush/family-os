import { describe, expect, it } from 'vitest'
import { deplacer, etapeEnCours, trierProgramme } from '../programme'

const e = (id: string, time?: string, ordre?: number) => ({ id, time, ordre })

describe('Programme réordonnable', () => {
  it('sans ordre choisi : par heure', () => {
    expect(trierProgramme([e('b', '16:30'), e('a', '15:00'), e('c')]).map(x => x.id)).toEqual(['a', 'b', 'c'])
  })
  it('l’ordre choisi à la main l’emporte sur l’heure', () => {
    expect(trierProgramme([e('a', '15:00', 20), e('b', '16:30', 10)]).map(x => x.id)).toEqual(['b', 'a'])
  })
  it('monter et descendre une étape', () => {
    const l = [e('a', '15:00'), e('b', '15:30'), e('c', '16:30')]
    expect(deplacer(l, 'c', -1).map(x => x.id)).toEqual(['a', 'c', 'b'])
    expect(deplacer(l, 'a', -1).map(x => x.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('Mode Jour J', () => {
  const l = [e('a', '15:00'), e('b', '15:30'), e('c', '16:30')]
  it('avant la première étape : la première', () => { expect(etapeEnCours(l, 14 * 60)).toBe(0) })
  it('à 15 h 45 : la deuxième', () => { expect(etapeEnCours(l, 15 * 60 + 45)).toBe(1) })
  it('après la dernière : la dernière', () => { expect(etapeEnCours(l, 20 * 60)).toBe(2) })
})
