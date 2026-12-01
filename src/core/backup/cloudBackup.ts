/**
 * Sauvegarde du cloud : télécharge toutes les lignes Supabase de l'utilisatrice,
 * y compris celles marquées supprimées (deleted_at), par pages (voir pagination.ts).
 * Lecture seule : aucune écriture côté Supabase ni dans Dexie.
 *
 * Une table illisible (absente de Supabase, erreur réseau…) n'arrête pas la
 * sauvegarde : elle est signalée dans `avertissements` et les autres continuent.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { SCHEMA_VERSION } from '../db/database'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, buildTable, type BackupFile } from './backupFormat'
import { lireToutesLesPages } from '../sync/pagination'

interface CloudRow {
  id: string
  data: Record<string, unknown> | null
  updated_at: string
  deleted_at: string | null
}

export interface ResumeCloud {
  table: string
  lignes: number
  supprimees: number
}

export type ProgressionCloud = (index: number, total: number, table: string) => void

export async function exportCloud(
  supabase: SupabaseClient,
  tableMap: Record<string, string>,
  onProgression?: ProgressionCloud,
): Promise<{ backup: BackupFile; resume: ResumeCloud[] }> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi pour sauvegarder le cloud.')

  const tables: BackupFile['tables'] = {}
  const resume: ResumeCloud[] = []
  const avertissements: NonNullable<BackupFile['avertissements']> = []
  const entrees = Object.entries(tableMap)

  for (const [i, [dexieTable, supaTable]] of entrees.entries()) {
    onProgression?.(i + 1, entrees.length, dexieTable)
    const { data: rows, error } = await lireToutesLesPages<CloudRow>((from, to) =>
      supabase
        .from(supaTable)
        .select('id, data, updated_at, deleted_at')
        .eq('user_id', session.user.id)
        .order('id')
        .range(from, to))
    const erreur = error?.message ?? null
    if (erreur) {
      console.warn(`[sauvegarde cloud] ${dexieTable} ignorée :`, erreur)
      avertissements.push({ table: dexieTable, message: erreur })
      continue
    }

    // Une ligne supprimée garde son contenu et reçoit deletedAt : restaurable plus tard.
    const records = rows.map(r => {
      const rec: Record<string, unknown> = { ...(r.data ?? {}), id: r.id }
      if (r.deleted_at && !rec.deletedAt) rec.deletedAt = r.deleted_at
      if (!rec.updatedAt) rec.updatedAt = r.updated_at
      return rec
    })
    tables[dexieTable] = await buildTable(records)
    resume.push({ table: dexieTable, lignes: rows.length, supprimees: rows.filter(r => r.deleted_at).length })
  }

  return {
    backup: {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      source: 'cloud',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tables,
      avertissements,
    },
    resume,
  }
}
