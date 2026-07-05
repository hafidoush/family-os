/**
 * SyncService — synchronisation bidirectionnelle Dexie ↔ Supabase
 *
 * Stratégie :
 *   - Pull au démarrage : fetch toutes les lignes Supabase → upsert Dexie
 *   - Push auto : hooks Dexie interceptent chaque écriture → push Supabase
 *   - Realtime : subscription Supabase → applique les changements distants dans Dexie
 *
 * Tables synchronisées (8 prioritaires) :
 *   recettes, recettesIngredients, menus, menuSlots,
 *   coursesItems, membres, evenements, taches, pensees
 */

import { supabase } from '../supabase/client'
import { db } from '../db/database'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { addToQueue, removeFromQueue, getQueue, setLastPullAt, setLastError, clearLastError } from './syncQueue'

// Guard : empêche les hooks Dexie de re-pousser vers Supabase pendant un pullAll
// (sinon bulkDelete déclenche softDeleteRecord qui écrase le champ data avec { id })
let isPulling = false

// Permet aux opérations de nettoyage local de supprimer sans déclencher softDeleteRecord
export function setHooksSuppressed(val: boolean) { isPulling = val }

// Comparaison de timestamps robuste — gère Date, ISO string, et nombre (ms epoch)
function tsMs(ts: unknown): number {
  if (ts instanceof Date) return ts.getTime()
  if (typeof ts === 'string' && ts) return new Date(ts).getTime()
  if (typeof ts === 'number') return ts
  return 0
}

// Champs exclus du push Supabase — trop volumineux pour l'egress gratuit.
// Ces champs restent dans Dexie local uniquement (pas de sync inter-appareils pour les images).
// avatar membre est intentionnellement synchronisé (petite taille).
const BLOB_FIELDS: Record<string, string[]> = {
  recettes:  ['imageData'],  // photos recettes en base64 (plusieurs Mo chacune)
  souvenirs: ['imageData'],  // photos souvenirs
}

// Mapping nom de table Dexie → nom de table Supabase
const TABLE_MAP: Record<string, string> = {
  // Produits en premier : les ingrédients référencent des produits,
  // ils doivent être dans Dexie avant que les ingrédients soient tirés
  produits:                 'produits',
  categoriesProduits:       'categories_produits',
  recettes:                 'recettes',
  recettesIngredients:      'recettes_ingredients',
  menus:                    'menus',
  menuSlots:                'menu_slots',
  coursesItems:             'courses_items',
  membres:                  'membres',
  evenements:               'evenements',
  taches:                   'taches',
  pensees:                  'pensees',
  humeurs:                  'humeurs',
  activites:                'activites',
  planificationsActivites:  'planifications_activites',
  pieces:                   'pieces',
  projetsMaison:            'projets_maison',
  souvenirs:                'souvenirs',
  reunionsFamille:          'reunions_famille',
  routines:                 'routines',
  routineItems:             'routine_items',
  enfants:                  'enfants',
  notes:                    'notes',
  selfCareItems:            'self_care_items',
  sportSessions:            'sport_sessions',
  sessionsPreparation:      'sessions_preparation',
  competences:              'competences',
  competencesSuivi:         'competences_suivi',
  elementsReligion:         'elements_religion',
  wishlistItems:            'wishlist_items',
  enveloppes:               'enveloppes',
  transactions:             'transactions',
  programmesPedagogiques:   'programmes_pedagogiques',
  activitesProgramme:       'activites_programme',
  programmesAnnuels:        'programmes_annuels',
  categoriesRecettes:       'categories_recettes',
  categoriesActivites:      'categories_activites',
  tags:                     'tags',
  evenementsDetails:        'evenements_details',
  sortiesPersonnelles:      'sorties_personnelles',
}

const DEXIE_TABLES = Object.keys(TABLE_MAP)

// ── Push un enregistrement vers Supabase ──────────────────────────────────────
export async function pushRecord(dexieTable: string, record: Record<string, unknown>) {
  const supaTable = TABLE_MAP[dexieTable]
  if (!supaTable) return

  const { data: { session } } = await supabase.auth.getSession()
  if (!session) {
    await addToQueue(dexieTable, record.id as string, 'no-session')
    return
  }

  // Exclure les champs Blob — non sérialisables en JSON
  const blobFields = BLOB_FIELDS[dexieTable] ?? []
  const data = blobFields.length
    ? Object.fromEntries(Object.entries(record).filter(([k]) => !blobFields.includes(k)))
    : record

  const { error } = await supabase
    .from(supaTable)
    .upsert({
      id:         record.id,
      user_id:    session.user.id,
      data,
      // Utiliser l'updatedAt réel du record pour que la résolution de conflit soit correcte.
      // Si on utilisait new Date() ici, un push tardif d'un vieux record écraserait un plus récent.
      updated_at: record.updatedAt ? new Date(record.updatedAt as string).toISOString() : new Date().toISOString(),
      deleted_at: record.deletedAt ? new Date(record.deletedAt as string).toISOString() : null,
    }, { onConflict: 'id' })

  if (error) {
    console.warn(`[sync] push ${dexieTable}:`, error.message)
    await addToQueue(dexieTable, record.id as string, error.message)
    await setLastError(`${dexieTable}: ${error.message}`)
  } else {
    await removeFromQueue(dexieTable, record.id as string)
  }
}

// ── Soft-delete sur Supabase ──────────────────────────────────────────────────
// Upsert (pas update) : crée un tombstone même si la ligne n'existait pas encore
// dans Supabase (cas des enregistrements seedés ou créés hors-ligne)
export async function softDeleteRecord(dexieTable: string, id: string) {
  const supaTable = TABLE_MAP[dexieTable]
  if (!supaTable) return

  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return

  const now = new Date().toISOString()
  // Update only — never overwrite the data field on delete (data would be lost)
  const { error } = await supabase
    .from(supaTable)
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', session.user.id)

  if (error) console.warn(`[sync] delete ${dexieTable}:`, error.message)
}

// ── Pull initial : Supabase → Dexie ──────────────────────────────────────────
export async function pullAll() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return

  isPulling = true
  try {
  for (const dexieTable of DEXIE_TABLES) {
    const supaTable = TABLE_MAP[dexieTable]

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = (db as any)[dexieTable]
    if (!table) continue

    // Charger l'état local + la file d'attente UNE SEULE FOIS par table
    // Utilisé à la fois pour l'étape 1 (guard delete) et l'étape 2 (conflict resolution)
    const existing = await table.toArray()
    const localMap = new Map<string, Record<string, unknown>>(
      existing.map((r: Record<string, unknown>) => [r.id as string, r])
    )
    const pendingQueue = await getQueue()
    const pendingIds = new Set(
      pendingQueue.filter(q => q.table === dexieTable).map(q => q.id)
    )

    // 1. Supprimer localement les enregistrements effacés sur Supabase
    // Guard : ne supprime jamais un enregistrement local plus récent que la suppression distante,
    // ni un enregistrement dont le push est encore en attente (pendingIds)
    const { data: deleted } = await supabase
      .from(supaTable)
      .select('id, deleted_at')
      .eq('user_id', session.user.id)
      .not('deleted_at', 'is', null)

    if (deleted?.length) {
      const toDelete = (deleted as { id: string; deleted_at: string }[])
        .filter(r => {
          if (pendingIds.has(r.id)) return false
          const local = localMap.get(r.id)
          if (!local) return true
          return tsMs(r.deleted_at) >= tsMs(local.updatedAt)
        })
        .map(r => r.id)
      if (toDelete.length) await table.bulkDelete(toDelete)
    }

    // 2. Récupérer et appliquer les enregistrements vivants
    const { data, error } = await supabase
      .from(supaTable)
      .select('id, data, updated_at, deleted_at')
      .eq('user_id', session.user.id)
      .is('deleted_at', null)

    if (error) {
      console.warn(`[sync] pull ${dexieTable}:`, error.message)
      continue
    }
    if (!data?.length) continue

    let records = data
      .filter((row: { id: string; updated_at: string; data: Record<string, unknown> }) => {
        // Tombstone détecté : data ne contient que l'id — créé par l'ancien bug softDeleteRecord
        // Ne jamais écrire ces records vides dans Dexie, ils casseraient toute UI qui lit .nom
        if (row.data && Object.keys(row.data).length === 1 && 'id' in row.data) return false
        // Modification locale non encore envoyée — priorité absolue au local
        if (pendingIds.has(row.id)) return false
        const local = localMap.get(row.id)
        if (!local) {
          if (dexieTable === 'categoriesProduits') console.log(`[pull] categoriesProduits NOUVEAU id=${row.id} nom=${(row.data as {nom?:string}).nom} updated_at=${row.updated_at}`)
          return true
        }
        // Le remote est vivant (deleted_at IS NULL) mais local est soft-deleté.
        // Ne restaurer que si le remote est strictement plus récent que la suppression locale.
        // Sinon, la suppression locale gagne (elle sera poussée à la prochaine synchro).
        if (local.deletedAt) {
          return tsMs(row.updated_at) > tsMs(local.updatedAt as string)
        }
        // Remote gagne seulement s'il est strictement plus récent
        const remoteWins = tsMs(row.updated_at) > tsMs(local.updatedAt)
        if (dexieTable === 'categoriesProduits') console.log(`[pull] categoriesProduits id=${row.id} nom=${(row.data as {nom?:string}).nom} remote=${row.updated_at} local=${local.updatedAt} → ${remoteWins ? 'SUPABASE GAGNE' : 'local gagne'}`)
        return remoteWins
      })
      .map((row: { data: Record<string, unknown> }) => row.data)

    // Préserver les champs Blob locaux (non synchronisés via Supabase)
    const blobFields = BLOB_FIELDS[dexieTable]
    if (blobFields?.length) {
      records = records.map((r: Record<string, unknown>) => {
        const local = localMap.get(r.id as string)
        if (!local) return r
        const preserved = Object.fromEntries(
          blobFields
            .filter(f => local[f] !== undefined && local[f] !== null)
            .map(f => [f, local[f]])
        )
        return { ...r, ...preserved }
      })
    }

    await table.bulkPut(records)
  }

  // Filet de sécurité : vérifier que tous les produits référencés par des ingrédients
  // existent localement — les fetcher depuis Supabase s'ils manquent.
  // Couvre le cas où le push d'un produit a échoué (NetworkError, throttle, offline).
  try {
    const ings = await db.recettesIngredients.filter(i => !i.deletedAt && !!i.produit).toArray()
    const allIds = [...new Set(ings.map(i => i.produit))]
    const missing: string[] = []
    for (const id of allIds) {
      const exists = await db.produits.get(id)
      if (!exists) missing.push(id)
    }
    if (missing.length > 0) {
      console.log(`[sync] repair: ${missing.length} produit(s) manquant(s), fetch depuis Supabase`)
      console.log(`[sync] repair IDs manquants:`, missing)
      const { data: rows } = await supabase
        .from('produits')
        .select('id, data')
        .in('id', missing)
        .eq('user_id', session.user.id)
      if (rows?.length) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await db.produits.bulkPut(rows.map((r: { data: Record<string, unknown> }) => r.data as any))
        console.log(`[sync] repair: ${rows.length} produit(s) récupéré(s)`)
      }
    }
  } catch (e) {
    console.warn('[sync] repair produits manquants:', e)
  }

  // Filet de sécurité : re-fetch TOUS les ingrédients vivants depuis Supabase pour
  // toutes les recettes locales. Couvre les ingrédients partiellement manquants (pas
  // seulement le cas "zéro ingrédient") — par ex. si seulement 4 sur 11 sont présents.
  // bulkPut est idempotent : les ingrédients déjà en local ne sont écrasés que si le
  // remote est plus récent (guard tsMs ci-dessus dans le loop principal).
  try {
    const recettes = await db.recettes.filter(r => !r.deletedAt).toArray()
    const recetteIds = recettes.map(r => r.id)
    if (recetteIds.length > 0) {
      // Fetch par batch de 50 pour éviter les URLs trop longues
      const BATCH = 50
      let restored = 0
      for (let i = 0; i < recetteIds.length; i += BATCH) {
        const batch = recetteIds.slice(i, i + BATCH)
        const { data: rows } = await supabase
          .from('recettes_ingredients')
          .select('id, data, deleted_at')
          .in('data->>recette', batch)
          .eq('user_id', session.user.id)
          .is('deleted_at', null)
        if (rows?.length) {
          // N'upsert que les ingrédients absents ou soft-deletés localement
          const localIngs = await db.recettesIngredients
            .where('id').anyOf(rows.map((r: { id: string }) => r.id))
            .toArray()
          const localIngMap = new Map(localIngs.map(i => [i.id, i]))
          const toWrite = rows.filter((r: { id: string; data: Record<string, unknown> }) => {
            const local = localIngMap.get(r.id)
            if (!local) return true
            if (local.deletedAt) return true
            return false
          })
          if (toWrite.length) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await db.recettesIngredients.bulkPut(toWrite.map((r: { data: Record<string, unknown> }) => r.data as any))
            restored += toWrite.length
          }
        }
      }
      if (restored > 0) console.log(`[sync] repair ingrédients: ${restored} restauré(s)`)
    }
  } catch (e) {
    console.warn('[sync] repair ingrédients:', e)
  }

  await setLastPullAt()
  await clearLastError()
  } finally {
    isPulling = false
  }
}

// ── Hooks Dexie : intercepte toutes les écritures ────────────────────────────
let hooksInstalled = false

export function installDexieHooks() {
  if (hooksInstalled) return
  hooksInstalled = true

  for (const dexieTable of DEXIE_TABLES) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = (db as any)[dexieTable]
    if (!table) continue

    table.hook('creating', (_key: string, obj: Record<string, unknown>) => {
      if (isPulling) return
      pushRecord(dexieTable, obj)
    })

    table.hook('updating', (mods: Record<string, unknown>, _key: string, obj: Record<string, unknown>) => {
      if (isPulling) return
      pushRecord(dexieTable, { ...obj, ...mods })
    })

    // Soft delete : on ne supprime jamais physiquement côté Supabase
    // Guard isPulling : évite d'écraser les données Supabase pendant un pullAll
    table.hook('deleting', (key: string) => {
      if (isPulling) return
      softDeleteRecord(dexieTable, key as string)
    })
  }
}

// ── Realtime : Supabase → Dexie en temps réel ────────────────────────────────
let realtimeChannel: RealtimeChannel | null = null
let realtimeRetryTimeout: ReturnType<typeof setTimeout> | null = null
let realtimeRetryDelay = 5000 // ms, doublé à chaque échec (max 60s)

function buildRealtimeChannel() {
  const channel = supabase.channel('family-os-sync')

  for (const dexieTable of DEXIE_TABLES) {
    const supaTable = TABLE_MAP[dexieTable]

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: supaTable },
      async (payload) => {
        // Ne jamais appliquer de changements distants pendant un pullAll
        // (pullAll gère déjà sa propre résolution de conflits avec timestamps)
        if (isPulling) return

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const table = (db as any)[dexieTable]
        if (!table) return

        if (payload.eventType === 'DELETE') {
          await table.delete(payload.old.id)
          return
        }

        const row = payload.new as { data: Record<string, unknown>; deleted_at: string | null; updated_at: string }
        if (!row.data) return

        // Tombstone guard : data = {id} uniquement → ancien bug softDeleteRecord, ignorer
        if (Object.keys(row.data).length === 1 && 'id' in row.data) return

        // Résolution de conflit : ne jamais écraser une version locale plus récente
        const local: Record<string, unknown> | undefined = await table.get(row.data.id)
        if (dexieTable === 'categoriesProduits') {
          const remoteTs = row.deleted_at ?? row.updated_at ?? ''
          const localWins = local && tsMs(remoteTs) <= tsMs(local.updatedAt)
          console.log(`[realtime] categoriesProduits event=${payload.eventType} id=${row.data.id} nom=${(row.data as {nom?:string}).nom} remote=${row.updated_at} local=${local?.updatedAt ?? 'absent'} → ${localWins ? 'local gagne (ignoré)' : 'SUPABASE APPLIQUÉ'}`)
        }
        if (local) {
          // Le remote doit être STRICTEMENT plus récent que le local pour s'appliquer
          const remoteTs = row.deleted_at ?? row.updated_at ?? ''
          if (tsMs(remoteTs) <= tsMs(local.updatedAt)) return
        }

        if (row.deleted_at) {
          await table.delete(row.data.id)
        } else {
          // Préserver les champs Blob locaux non synchronisés
          const blobFields = BLOB_FIELDS[dexieTable]
          if (blobFields?.length && local) {
            blobFields.forEach(f => {
              if ((local as Record<string, unknown>)[f] instanceof Blob) row.data[f] = (local as Record<string, unknown>)[f]
            })
          }
          await table.put(row.data)
        }
      }
    )
  }

  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      console.log('[sync] realtime actif')
      realtimeRetryDelay = 5000 // reset backoff après succès
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      console.warn(`[sync] realtime ${status} — reconnexion dans ${realtimeRetryDelay / 1000}s`)
      realtimeChannel = null
      if (realtimeRetryTimeout) clearTimeout(realtimeRetryTimeout)
      // Defer removeChannel to exit the current subscribe callback stack first (prevents infinite recursion)
      setTimeout(() => {
        supabase.removeChannel(channel)
        realtimeRetryTimeout = setTimeout(() => {
          realtimeRetryDelay = Math.min(realtimeRetryDelay * 2, 60_000)
          startRealtime()
        }, realtimeRetryDelay)
      }, 0)
    }
  })

  return channel
}

export function startRealtime() {
  if (realtimeChannel) return
  realtimeChannel = buildRealtimeChannel()
}

// ── Rejoue les pushes échoués ─────────────────────────────────────────────────
export async function drainQueue(): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return

  const queue = await getQueue()
  if (queue.length === 0) return

  console.log(`[sync] drainQueue — ${queue.length} élément(s) en attente`)

  for (const item of queue) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = (db as any)[item.table]
    if (!table) continue
    const record = await table.get(item.id)
    if (record) {
      await pushRecord(item.table, record)
    } else {
      // Enregistrement supprimé de Dexie — retirer de la queue pour ne pas bloquer indéfiniment
      await removeFromQueue(item.table, item.id)
    }
  }
}

export function stopRealtime() {
  if (realtimeRetryTimeout) {
    clearTimeout(realtimeRetryTimeout)
    realtimeRetryTimeout = null
  }
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel)
    realtimeChannel = null
  }
}
