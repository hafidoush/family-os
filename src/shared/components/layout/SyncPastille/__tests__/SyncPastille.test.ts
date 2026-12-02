import { describe, expect, it } from 'vitest'
import { texteSync } from '../SyncPastille'

describe('Pastille de synchronisation : textes', () => {
  const base = { pendingCount: 0, lastPullAt: new Date(Date.now() - 5 * 60000) }
  it('synchronisé, avec la dernière synchronisation', () => {
    expect(texteSync({ ...base, state: 'synced' })).toEqual({ titre: 'Tout est synchronisé', detail: 'Dernière synchronisation : il y a 5 min' })
  })
  it('en attente, au singulier et au pluriel', () => {
    expect(texteSync({ ...base, state: 'pending', pendingCount: 1 }).titre).toBe('1 modification en attente')
    expect(texteSync({ ...base, state: 'pending', pendingCount: 3 }).titre).toBe('3 modifications en attente')
  })
  it('hors ligne et erreur, sans point d\'exclamation', () => {
    for (const state of ['offline', 'error', 'syncing'] as const) {
      const t = texteSync({ ...base, state })
      expect(t.titre + t.detail).not.toContain('!')
    }
  })
  it('jamais synchronisé', () => {
    expect(texteSync({ state: 'synced', pendingCount: 0, lastPullAt: null }).detail).toContain('jamais')
  })
})
