/**
 * FAMILY OS — usePrieres
 *
 * Réglages des horaires de prière, stockés dans parametresSync sous la clé 'prieres'.
 * Cette table n'est pas synchronisée avec Supabase : la position reste sur l'appareil.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useState } from 'react'
import { db } from '../../core/db/database'
import { newEntity, withUpdate } from '../../core/db/helpers'
import { getAgendaItems } from '../../core/agenda/agendaItems'
import { estRamadan, normaliserReglages, type ReglagesPrieres } from '../../core/prieres/prieres'
import type { ParametreSync } from '../types'

const CLE = 'prieres'

function lire(valeur?: string): ReglagesPrieres {
  if (!valeur) return normaliserReglages(null)
  try { return normaliserReglages(JSON.parse(valeur)) } catch { return normaliserReglages(null) }
}

/** Réglages courants (undefined pendant le premier chargement). */
export function useReglagesPrieres(): ReglagesPrieres | undefined {
  const raw = useLiveQuery(() => db.parametresSync.where('cle').equals(CLE).first().then(r => r ?? null), [])
  return raw === undefined ? undefined : lire(raw?.valeur)
}

export function useReglagesPrieresEditable() {
  const reglages = useReglagesPrieres()
  const save = useCallback(async (patch: Partial<ReglagesPrieres>) => {
    const existing = await db.parametresSync.where('cle').equals(CLE).first()
    const valeur = JSON.stringify(normaliserReglages({ ...lire(existing?.valeur), ...patch }))
    if (existing) {
      await db.parametresSync.update(existing.id, withUpdate<ParametreSync>({ valeur, derniereModification: new Date() }))
    } else {
      await db.parametresSync.add(newEntity<ParametreSync>({ cle: CLE, valeur, derniereModification: new Date() }))
    }
  }, [])
  return { reglages, save }
}

/** L'heure courante, rafraîchie chaque minute (à la minute pile). */
export function useInstant(): Date {
  const [d, setD] = useState(() => new Date())
  useEffect(() => {
    let t: number
    const caler = () => { t = window.setTimeout(() => { setD(new Date()); caler() }, 60000 - (Date.now() % 60000) + 50) }
    caler()
    return () => window.clearTimeout(t)
  }, [])
  return d
}

/** Vrai si le jour tombe dans une période « Ramadan » de l'Agenda. */
export function useRamadan(jour: string): boolean {
  return useLiveQuery(async () => {
    return estRamadan(await getAgendaItems(jour, jour), jour)
  }, [jour]) ?? false
}
