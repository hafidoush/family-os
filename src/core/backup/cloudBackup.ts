/**
 * Sauvegarde du cloud : télécharge toutes les lignes Supabase de l'utilisatrice,
 * y compris celles marquées supprimées (deleted_at), par pages de 1 000.
 * Lecture seule : aucune écriture côté Supabase ni dans Dexie.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { SCHEMA_VERSION } from '../db/database'
import { BACKUP_FORMAT, BACKUP_FORMAT_VERSION, buildTable, type BackupFile } from './backupFormat'

const PAGE = 1000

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

export async function exportCloud(
  supabase: SupabaseClient,
  tableMap: Record<string, string>,
): Promise<{ backup: BackupFile; resume: ResumeCloud[] }> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Connecte-toi pour sauvegarder le cloud.')

  const tables: BackupFile['tables'] = {}
  const resume: ResumeCloud[] = []

  for (const [dexieTable, supaTable] of Object.entries(tableMap)) {
    const rows: CloudRow[] = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(supaTable)
        .select('id, data, updated_at, deleted_at')
        .eq('user_id', session.user.id)
        .order('id')
        .range(from, from + PAGE - 1)
      if (error) throw new Error(`${dexieTable} : ${error.message}`)
      rows.push(...((data ?? []) as CloudRow[]))
      if (!data || data.length < PAGE) break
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
    },
    resume,
  }
}
