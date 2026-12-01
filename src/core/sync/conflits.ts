/**
 * Journal des conflits de synchronisation (table Supabase sync_conflits, script 008).
 *
 * Quand un appareil envoie une version plus ancienne que celle déjà dans le
 * cloud, Supabase la refuse et la copie dans ce journal. L'app le consulte dans
 * Paramètres › Synchronisation : rien n'est perdu sans que l'utilisatrice le sache,
 * et elle peut réappliquer la version refusée si c'était la bonne.
 */
import { supabase } from '../supabase/client'
import { db } from '../db/database'
import { TABLE_MAP } from './syncService'
import { reviveDates } from './dates'

export interface Conflit {
  id: number
  table_name: string
  record_id: string
  date_refusee: string | null
  date_gardee: string | null
  donnees_refusees: Record<string, unknown> | null
  donnees_gardees: Record<string, unknown> | null
  appareil: string | null
  cree_le: string
}

/** Conflits non encore traités. `disponible` est faux tant que le script 008 n'est pas installé. */
export async function listerConflits(): Promise<{ conflits: Conflit[]; disponible: boolean }> {
  const { data, error } = await supabase
    .from('sync_conflits')
    .select('*')
    .eq('vu', false)
    .order('cree_le', { ascending: false })
    .limit(50)
  if (error) return { conflits: [], disponible: false }
  return { conflits: (data ?? []) as Conflit[], disponible: true }
}

export async function marquerConflitVu(id: number): Promise<void> {
  const { error } = await supabase.from('sync_conflits').update({ vu: true }).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Table Dexie correspondant à une table Supabase. */
export function tableLocale(tableSupabase: string): string | undefined {
  return Object.entries(TABLE_MAP).find(([, supa]) => supa === tableSupabase)?.[0]
}

/**
 * Réapplique la version refusée : elle est réécrite sur l'appareil avec une date
 * de modification à l'instant, donc plus récente que celle du cloud, et partira
 * au cloud par la synchronisation normale.
 */
export async function reappliquerVersionRefusee(c: Conflit): Promise<void> {
  const table = tableLocale(c.table_name)
  if (!table || !c.donnees_refusees) throw new Error('Version introuvable')
  const ligne = reviveDates(table, { ...c.donnees_refusees, id: c.record_id })
  await db.table(table).put({ ...ligne, updatedAt: new Date() })
  await marquerConflitVu(c.id)
}

/** Champs qui diffèrent entre les deux versions (dates de modification exclues). */
export function differences(c: Conflit): { champ: string; refuse: unknown; garde: unknown }[] {
  const a = c.donnees_refusees ?? {}, b = c.donnees_gardees ?? {}
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter(k => !['updatedAt', 'createdAt', 'deviceId'].includes(k))
    .filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map(k => ({ champ: k, refuse: a[k], garde: b[k] }))
}
