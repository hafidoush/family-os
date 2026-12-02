import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { db } from '../../db/database'
import {
  parseBackupText, reviveValue, tableChecksum, tagValue, verifyBackupFile, type ParsedBackup,
} from '../backupFormat'
import {
  VERIFICATION_DB_NAME, appliquerFusion, creerInstantane, essaiRestauration, exportLocal,
  listerInstantanes, planifierFusion,
} from '../backupService'
import { exportCloud } from '../cloudBackup'

// Données de test isolées : base simulée en mémoire (fake-indexeddb), jamais la vraie base.

const T0 = new Date('2026-12-01T10:00:00.000Z')
const T1 = new Date('2026-12-02T10:00:00.000Z')

function evt(id: string, titre: string, updatedAt = T0) {
  return {
    id, titre, type: 'anniversaire' as const, dateDebut: new Date('2026-12-06T12:00:00.000Z'),
    journeeEntiere: true, recurrence: true, contexteMedical: false, archive: false,
    createdAt: T0, updatedAt, deviceId: 'test',
  }
}

async function remplirBase() {
  await db.evenements.bulkPut([evt('e1', 'Anniversaire Amel'), evt('e2', 'Mariage Lille')])
  await db.taches.bulkPut([{
    id: 't1', titre: 'Acheter un cadeau', statut: 'a_faire', moduleOrigine: 'famille',
    recurrence: false, archive: false, evenementAssocie: 'e1',
    dateEcheance: new Date('2026-12-05T00:00:00.000Z'), createdAt: T0, updatedAt: T0, deviceId: 'test',
  } as never])
  await db.evenementsDetails.put({
    id: 'e1', evenementId: 'e1', nbAdultes: 4, prenomInvites: ['Rania'], archive: false,
    createdAt: T0, updatedAt: T0, deviceId: 'test',
  } as never)
}

function relire(backup: unknown): ParsedBackup {
  return parseBackupText(JSON.stringify(backup))
}

beforeEach(async () => {
  db.close()
  await Dexie.delete('FamilyOS')
  await db.open()
})

describe('format de sauvegarde', () => {
  it('marque les dates et les revivifie à l\'identique', () => {
    const tagged = tagValue({ a: T0, b: [T1], c: 'texte', d: undefined })
    expect(tagged).toEqual({ a: { $date: T0.toISOString() }, b: [{ $date: T1.toISOString() }], c: 'texte' })
    const revived = reviveValue(JSON.parse(JSON.stringify(tagged))) as { a: Date; b: Date[] }
    expect(revived.a).toBeInstanceOf(Date)
    expect(revived.a.getTime()).toBe(T0.getTime())
    expect(revived.b[0].getTime()).toBe(T1.getTime())
  })

  it('donne la même empreinte quel que soit l\'ordre des lignes et des clés', async () => {
    const a = await tableChecksum([{ id: '1', x: 1, y: 2 }, { id: '2', x: 3 }])
    const b = await tableChecksum([{ id: '2', x: 3 }, { y: 2, x: 1, id: '1' }])
    const c = await tableChecksum([{ id: '1', x: 1, y: 99 }, { id: '2', x: 3 }])
    expect(a).toBe(b)
    expect(a).not.toBe(c)
  })

  it('refuse un fichier qui n\'est pas une sauvegarde', () => {
    expect(() => parseBackupText('pas du json')).toThrow()
    expect(() => parseBackupText('{"hello":1}')).toThrow()
  })

  it('lit encore les anciens exports de Paramètres', () => {
    const parsed = parseBackupText(JSON.stringify({ version: 14, exportedAt: 'x', data: { evenements: [{ id: 'e1' }] } }))
    expect(parsed.kind).toBe('legacy')
  })
})

describe('sauvegarde de l\'appareil', () => {
  it('contient toutes les tables, sauf les instantanés, avec les bons nombres', async () => {
    await remplirBase()
    const backup = await exportLocal()
    const attendues = db.tables.map(t => t.name).filter(n => n !== 'exportSnapshots' && n !== 'photosEnAttente').sort()
    expect(Object.keys(backup.tables).sort()).toEqual(attendues)
    expect(backup.tables.evenements.count).toBe(2)
    expect(backup.tables.evenementsDetails.count).toBe(1) // oubliée par l'ancien export
    expect(backup.tables.exportSnapshots).toBeUndefined()
  })

  it('sauvegarde → restauration d\'essai → empreintes identiques, sans toucher la vraie base', async () => {
    await remplirBase()
    const parsed = relire(await exportLocal())
    expect(parsed.kind).toBe('backup')
    if (parsed.kind !== 'backup') return

    expect((await verifyBackupFile(parsed.file)).every(v => v.empreinteOk)).toBe(true)

    const essai = await essaiRestauration(parsed)
    expect(essai.length).toBeGreaterThan(30)
    expect(essai.every(r => r.empreinteIdentique)).toBe(true)

    // La vraie base est intacte et la base de vérification a été supprimée
    expect(await db.evenements.count()).toBe(2)
    expect(await Dexie.exists(VERIFICATION_DB_NAME)).toBe(false)

    // Les dates restaurées sont de vraies dates
    const t = (await db.taches.get('t1'))!
    expect(t.dateEcheance).toBeInstanceOf(Date)
  })

  it('détecte un fichier modifié à la main', async () => {
    await remplirBase()
    const backup = JSON.parse(JSON.stringify(await exportLocal()))
    backup.tables.evenements.rows[0].titre = 'Modifié'
    const parsed = parseBackupText(JSON.stringify(backup))
    if (parsed.kind !== 'backup') throw new Error('format')
    const verif = await verifyBackupFile(parsed.file)
    expect(verif.find(v => v.table === 'evenements')!.empreinteOk).toBe(false)
    expect(verif.filter(v => v.table !== 'evenements').every(v => v.empreinteOk)).toBe(true)
  })
})

describe('restauration « fusion »', () => {
  it('ajoute ce qui manque, remplace ce qui est plus ancien, ignore le reste, n\'efface rien', async () => {
    await remplirBase()
    const parsed = relire(await exportLocal())

    // Après la sauvegarde : e1 est supprimé, e2 est modifié plus récemment, e3 est créé
    await db.evenements.delete('e1')
    await db.evenements.put(evt('e2', 'Mariage Lille (modifié)', T1))
    await db.evenements.put(evt('e3', 'Nouveau rendez-vous'))

    const plan = await planifierFusion(parsed)
    const p = plan.find(x => x.table === 'evenements')!
    expect(p.ajouts.map(r => r.id)).toEqual(['e1'])
    expect(p.remplacements).toHaveLength(0)
    expect(p.ignores).toBe(1)

    const suspendre = vi.fn()
    const envoyer = vi.fn().mockResolvedValue(undefined)
    const n = await appliquerFusion(plan, { suspendreSync: suspendre, envoyer })

    expect(n).toBe(1)
    expect(suspendre.mock.calls).toEqual([[true], [false]])
    expect(envoyer).toHaveBeenCalledWith('evenements', expect.objectContaining({ id: 'e1' }))
    expect((await db.evenements.get('e2'))!.titre).toBe('Mariage Lille (modifié)') // le plus récent gagne
    expect(await db.evenements.get('e3')).toBeDefined() // rien n'est effacé
    expect(await db.evenements.get('e1')).toBeDefined() // ce qui manquait est revenu
  })

  it('remplace une version locale plus ancienne que la sauvegarde', async () => {
    await db.evenements.put(evt('e1', 'Ancien titre', T0))
    const parsed = relire({ version: 14, data: { evenements: [{ ...evt('e1', 'Titre récent'), updatedAt: T1.toISOString() }] } })
    const plan = await planifierFusion(parsed)
    expect(plan[0].remplacements).toHaveLength(1)
    await appliquerFusion(plan)
    expect((await db.evenements.get('e1'))!.titre).toBe('Titre récent')
  })

  it('remet la synchronisation en marche même si l\'écriture échoue', async () => {
    const suspendre = vi.fn()
    const plan = [{ table: 'tableInconnue', ajouts: [{ id: 'x' }], remplacements: [], ignores: 0 }]
    await expect(appliquerFusion(plan, { suspendreSync: suspendre })).rejects.toThrow()
    expect(suspendre.mock.calls.at(-1)).toEqual([false])
  })
})

describe('instantanés automatiques', () => {
  it('garde seulement les 3 derniers', async () => {
    for (let i = 0; i < 5; i++) {
      await creerInstantane(`essai ${i}`)
      await new Promise(r => setTimeout(r, 5))
    }
    const liste = await listerInstantanes()
    expect(liste.map(s => s.motif)).toEqual(['essai 4', 'essai 3', 'essai 2'])
  })
})

describe('sauvegarde du cloud', () => {
  function fauxSupabase(lignesParTable: Record<string, unknown[]>) {
    const appels: Array<{ table: string; from: number }> = []
    const client = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
      from(table: string) {
        const q = {
          select: () => q, eq: () => q, order: () => q,
          range: async (from: number, to: number) => {
            appels.push({ table, from })
            if (table === 'sorties_personnelles') {
              return { data: null, error: { message: "Could not find the table 'public.sorties_personnelles' in the schema cache" } }
            }
            return { data: (lignesParTable[table] ?? []).slice(from, to + 1), error: null }
          },
        }
        return q
      },
    }
    return { client: client as unknown as SupabaseClient, appels }
  }

  it('lit toutes les pages et garde les lignes supprimées', async () => {
    const lignes = Array.from({ length: 2345 }, (_, i) => ({
      id: `i${i}`, data: { id: `i${i}`, nom: 'x', updatedAt: T0.toISOString() },
      updated_at: T0.toISOString(), deleted_at: i < 5 ? T1.toISOString() : null,
    }))
    const { client, appels } = fauxSupabase({ recettes_ingredients: lignes })
    const { backup, resume } = await exportCloud(client, { recettesIngredients: 'recettes_ingredients', menus: 'menus' })

    expect(appels.filter(a => a.table === 'recettes_ingredients').map(a => a.from)).toEqual([0, 1000, 2000])
    expect(backup.tables.recettesIngredients.count).toBe(2345)
    expect(resume.find(r => r.table === 'recettesIngredients')!.supprimees).toBe(5)
    expect(backup.tables.recettesIngredients.rows[0].deletedAt).toBe(T1.toISOString())
    expect(backup.source).toBe('cloud')
  })

  it('signale une table absente de Supabase sans arrêter les autres', async () => {
    const { client } = fauxSupabase({ menus: [{ id: 'm1', data: { id: 'm1' }, updated_at: T0.toISOString(), deleted_at: null }] })
    const progression = vi.fn()
    const { backup, resume } = await exportCloud(
      client,
      { sortiesPersonnelles: 'sorties_personnelles', menus: 'menus' },
      progression,
    )
    expect(backup.tables.sortiesPersonnelles).toBeUndefined()
    expect(backup.tables.menus.count).toBe(1)
    expect(backup.avertissements).toEqual([
      { table: 'sortiesPersonnelles', message: expect.stringContaining('sorties_personnelles') },
    ])
    expect(resume.map(r => r.table)).toEqual(['menus'])
    expect(progression.mock.calls).toEqual([[1, 2, 'sortiesPersonnelles'], [2, 2, 'menus']])
  })
})
