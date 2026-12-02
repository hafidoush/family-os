/**
 * Sauvegarde et restauration de la base de l'appareil (Dexie).
 *
 * Règles :
 * - La sauvegarde parcourt TOUTES les tables (sauf les instantanés eux-mêmes) :
 *   une nouvelle table ne peut pas être oubliée.
 * - Une sauvegarde est vérifiée en la restaurant dans une base à part
 *   (FamilyOS-verification), jamais dans la vraie base.
 * - La restauration « fusion » n'efface jamais rien : elle ajoute ce qui manque et
 *   remplace uniquement ce qui est plus ancien que la sauvegarde.
 */
import Dexie, { type Table } from 'dexie'
import { v4 as uuid } from 'uuid'
import { db, SCHEMA_VERSION } from '../db/database'
import {
  BACKUP_FORMAT, BACKUP_FORMAT_VERSION, buildTable, rowsOf, tagValue, tableChecksum,
  type BackupFile, type ParsedBackup,
} from './backupFormat'

// photosEnAttente : images en attente d'envoi (non sérialisables en JSON) ; les photos ont leur propre sauvegarde
const EXCLUDED_TABLES = new Set(['exportSnapshots', 'photosEnAttente'])
export const VERIFICATION_DB_NAME = 'FamilyOS-verification'
const SNAPSHOTS_GARDES = 3

function deviceId(): string | undefined {
  try { return localStorage.getItem('family-os-device-id') ?? undefined } catch { return undefined }
}

function tablesSauvegardees(database: Dexie): Table[] {
  return database.tables.filter(t => !EXCLUDED_TABLES.has(t.name))
}

/** Schéma Dexie d'une base, réutilisable pour créer une base de vérification identique. */
function schemaOf(database: Dexie): Record<string, string> {
  const out: Record<string, string> = {}
  for (const t of tablesSauvegardees(database)) {
    out[t.name] = [t.schema.primKey.src, ...t.schema.indexes.map(i => i.src)].join(', ')
  }
  return out
}

// ── Sauvegarde ───────────────────────────────────────────────────────────────

export async function exportLocal(database: Dexie = db): Promise<BackupFile> {
  const tables: BackupFile['tables'] = {}
  for (const t of tablesSauvegardees(database)) {
    tables[t.name] = await buildTable(await t.toArray())
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    source: 'appareil',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    deviceId: deviceId(),
    tables,
  }
}

// ── Restauration d'essai (base à part) ───────────────────────────────────────

export interface ResultatEssai {
  table: string
  lignes: number
  empreinteIdentique: boolean
}

/**
 * Restaure la sauvegarde dans une base séparée, la ressauvegarde, et compare les
 * empreintes table par table. La vraie base n'est jamais ouverte en écriture.
 */
export async function essaiRestauration(parsed: ParsedBackup, reference: Dexie = db): Promise<ResultatEssai[]> {
  await Dexie.delete(VERIFICATION_DB_NAME)
  const verif = new Dexie(VERIFICATION_DB_NAME)
  verif.version(1).stores(schemaOf(reference))
  await verif.open()
  try {
    const data = rowsOf(parsed)
    const connues = new Set(verif.tables.map(t => t.name))
    for (const [table, rows] of Object.entries(data)) {
      if (!connues.has(table)) continue
      await verif.table(table).bulkPut(rows)
    }
    const resultats: ResultatEssai[] = []
    for (const [table, rows] of Object.entries(data)) {
      if (!connues.has(table)) continue
      const relu = await verif.table(table).toArray()
      const avant = await tableChecksum(rows.map(r => tagValue(r) as Record<string, unknown>))
      const apres = await tableChecksum(relu.map(r => tagValue(r) as Record<string, unknown>))
      resultats.push({ table, lignes: relu.length, empreinteIdentique: avant === apres && relu.length === rows.length })
    }
    return resultats
  } finally {
    verif.close()
    await Dexie.delete(VERIFICATION_DB_NAME)
  }
}

// ── Restauration « fusion » (vraie base) ─────────────────────────────────────

function tsMs(ts: unknown): number {
  if (ts instanceof Date) return ts.getTime()
  if (typeof ts === 'string') return new Date(ts).getTime() || 0
  if (typeof ts === 'number') return ts
  return 0
}

export interface PlanTable {
  table: string
  ajouts: Record<string, unknown>[]
  remplacements: Record<string, unknown>[]
  ignores: number
}

/** Calcule ce que ferait la fusion, sans rien écrire. */
export async function planifierFusion(parsed: ParsedBackup, database: Dexie = db): Promise<PlanTable[]> {
  const data = rowsOf(parsed)
  const connues = new Set(tablesSauvegardees(database).map(t => t.name))
  const plan: PlanTable[] = []
  for (const [table, rows] of Object.entries(data)) {
    if (!connues.has(table)) continue
    const valides = rows.filter(r => r && r.id != null)
    const locaux = await database.table(table).bulkGet(valides.map(r => r.id as string))
    const p: PlanTable = { table, ajouts: [], remplacements: [], ignores: 0 }
    valides.forEach((row, i) => {
      const local = locaux[i] as Record<string, unknown> | undefined
      if (!local) p.ajouts.push(row)
      else if (tsMs(row.updatedAt) > tsMs(local.updatedAt)) p.remplacements.push(row)
      else p.ignores++
    })
    plan.push(p)
  }
  return plan
}

export interface OptionsFusion {
  /** Coupe l'envoi automatique au cloud pendant l'écriture (évite des centaines d'envois en vrac). */
  suspendreSync?: (actif: boolean) => void
  /** Envoie une ligne écrite au cloud, une fois l'écriture terminée. */
  envoyer?: (table: string, row: Record<string, unknown>) => Promise<void>
}

/** Applique un plan de fusion. N'efface jamais aucune ligne. Retourne le nombre de lignes écrites. */
export async function appliquerFusion(plan: PlanTable[], options: OptionsFusion = {}, database: Dexie = db): Promise<number> {
  const aEcrire = plan.filter(p => p.ajouts.length || p.remplacements.length)
  if (!aEcrire.length) return 0
  options.suspendreSync?.(true)
  try {
    await database.transaction('rw', aEcrire.map(p => database.table(p.table)), async () => {
      for (const p of aEcrire) {
        await database.table(p.table).bulkPut([...p.ajouts, ...p.remplacements])
      }
    })
  } finally {
    options.suspendreSync?.(false)
  }
  let n = 0
  for (const p of aEcrire) {
    const rows = [...p.ajouts, ...p.remplacements]
    n += rows.length
    if (!options.envoyer) continue
    for (let i = 0; i < rows.length; i += 10) {
      // Une erreur d'envoi n'annule pas la restauration : la synchronisation réessaiera
      await Promise.all(rows.slice(i, i + 10).map(r => options.envoyer!(p.table, r).catch(() => undefined)))
    }
  }
  return n
}

// ── Instantanés automatiques (avant migration ou restauration) ───────────────

export async function creerInstantane(motif: string, database: typeof db = db): Promise<string> {
  const backup = await exportLocal(database)
  const now = new Date()
  const id = uuid()
  await database.exportSnapshots.add({
    id,
    dateExport: now,
    versionSchema: String(SCHEMA_VERSION),
    donnees: JSON.stringify(backup),
    appareilSource: motif,
    createdAt: now,
    updatedAt: now,
  })
  const tous = await database.exportSnapshots.orderBy('dateExport').reverse().toArray()
  const enTrop = tous.slice(SNAPSHOTS_GARDES).map(s => s.id)
  if (enTrop.length) await database.exportSnapshots.bulkDelete(enTrop)
  return id
}

export async function listerInstantanes(database: typeof db = db) {
  const tous = await database.exportSnapshots.orderBy('dateExport').reverse().toArray()
  return tous.map(s => ({ id: s.id, date: s.dateExport, motif: s.appareilSource ?? '', taille: s.donnees.length }))
}

export async function lireInstantane(id: string, database: typeof db = db): Promise<string | undefined> {
  return (await database.exportSnapshots.get(id))?.donnees
}

// ── Téléchargement ───────────────────────────────────────────────────────────

export function telecharger(nomFichier: string, contenu: string): void {
  const blob = new Blob([contenu], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomFichier
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
