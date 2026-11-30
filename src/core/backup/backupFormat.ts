/**
 * Format de sauvegarde Family OS — fonctions pures (pas d'accès à la base).
 *
 * - Les dates sont marquées { $date: iso } pour redevenir des Date à la restauration.
 * - Chaque table porte son nombre de lignes et une empreinte SHA-256 calculée sur
 *   une forme canonique (lignes triées par clé, clés d'objet triées) : deux
 *   sauvegardes du même contenu ont toujours la même empreinte.
 */

export const BACKUP_FORMAT = 'family-os-backup'
export const BACKUP_FORMAT_VERSION = 1

export type BackupSource = 'appareil' | 'cloud'

export interface BackupTable {
  count: number
  sha256: string
  rows: Record<string, unknown>[]
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  formatVersion: number
  source: BackupSource
  schemaVersion: number
  exportedAt: string
  deviceId?: string
  tables: Record<string, BackupTable>
  /** Tables qui n'ont pas pu être lues (ex. absentes de Supabase) : signalées, pas bloquantes. */
  avertissements?: { table: string; message: string }[]
}

/** Ancien export (Paramètres → Exporter, avant décembre 2026) : { version, exportedAt, data } */
export interface LegacyExport {
  version?: number
  exportedAt?: string
  data: Record<string, unknown[]>
}

// ── Marquage des dates ────────────────────────────────────────────────────────

/** Remplace les Date par { $date } et les Blob (non sérialisables) par { $blob: 'ignore' }. */
export function tagValue(value: unknown): unknown {
  if (value instanceof Date) {
    return { $date: isNaN(value.getTime()) ? null : value.toISOString() }
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) return { $blob: 'ignore' }
  if (Array.isArray(value)) return value.map(tagValue)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue
      out[k] = tagValue(v)
    }
    return out
  }
  return value
}

/** Inverse de tagValue : { $date } redevient une Date. */
export function reviveValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reviveValue)
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    const keys = Object.keys(obj)
    if (keys.length === 1 && keys[0] === '$date') {
      return obj.$date === null ? new Date(NaN) : new Date(obj.$date as string)
    }
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) out[k] = reviveValue(v)
    return out
  }
  return value
}

// ── Empreinte ────────────────────────────────────────────────────────────────

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    return `{${Object.keys(obj).sort().map(k => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

function rowKey(row: Record<string, unknown>): string {
  return String(row.id ?? '')
}

/** Empreinte d'une table : indépendante de l'ordre des lignes et des clés. */
export async function tableChecksum(taggedRows: Record<string, unknown>[]): Promise<string> {
  const sorted = [...taggedRows].sort((a, b) => rowKey(a).localeCompare(rowKey(b)))
  const bytes = new TextEncoder().encode(canonical(sorted))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function buildTable(rawRows: unknown[]): Promise<BackupTable> {
  const rows = rawRows.map(r => tagValue(r) as Record<string, unknown>)
  return { count: rows.length, sha256: await tableChecksum(rows), rows }
}

// ── Lecture d'un fichier ─────────────────────────────────────────────────────

export type ParsedBackup =
  | { kind: 'backup'; file: BackupFile }
  | { kind: 'legacy'; file: LegacyExport }

export function parseBackupText(text: string): ParsedBackup {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('Fichier illisible : ce n\'est pas un JSON valide.')
  }
  const obj = json as Record<string, unknown>
  if (obj?.format === BACKUP_FORMAT) {
    if (typeof obj.formatVersion !== 'number' || obj.formatVersion > BACKUP_FORMAT_VERSION) {
      throw new Error('Cette sauvegarde vient d\'une version plus récente de Family OS.')
    }
    if (!obj.tables || typeof obj.tables !== 'object') {
      throw new Error('Sauvegarde incomplète : aucune table.')
    }
    return { kind: 'backup', file: obj as unknown as BackupFile }
  }
  if (obj?.data && typeof obj.data === 'object') {
    return { kind: 'legacy', file: obj as unknown as LegacyExport }
  }
  throw new Error('Format non reconnu : ce fichier n\'est pas une sauvegarde Family OS.')
}

export interface TableVerification {
  table: string
  attendu: number
  trouve: number
  empreinteOk: boolean
}

/** Recalcule nombres et empreintes d'une sauvegarde et les compare à ceux du fichier. */
export async function verifyBackupFile(file: BackupFile): Promise<TableVerification[]> {
  const out: TableVerification[] = []
  for (const [table, t] of Object.entries(file.tables)) {
    const rows = Array.isArray(t.rows) ? t.rows : []
    const sha = await tableChecksum(rows)
    out.push({ table, attendu: t.count, trouve: rows.length, empreinteOk: sha === t.sha256 && rows.length === t.count })
  }
  return out
}

/** Lignes d'une table, prêtes à écrire (dates revivifiées), quel que soit le format. */
export function rowsOf(parsed: ParsedBackup): Record<string, Record<string, unknown>[]> {
  const out: Record<string, Record<string, unknown>[]> = {}
  if (parsed.kind === 'backup') {
    for (const [table, t] of Object.entries(parsed.file.tables)) {
      out[table] = (t.rows ?? []).map(r => reviveValue(r) as Record<string, unknown>)
    }
  } else {
    for (const [table, rows] of Object.entries(parsed.file.data)) {
      if (Array.isArray(rows)) out[table] = rows as Record<string, unknown>[]
    }
  }
  return out
}

export function backupFileName(source: BackupSource, date = new Date()): string {
  const d = date.toISOString().slice(0, 16).replace('T', '_').replace(':', 'h')
  return `family-os-sauvegarde-${source}-${d}.json`
}
