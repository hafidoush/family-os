/**
 * FAMILY OS — useBatchCookingAnticipaion
 *
 * Calcule le nombre de jours restants avant la prochaine session
 * de batch cooking, par catégorie configurée dans les habitudes.
 *
 * Goûters et Petits-déjeuners sont maintenant deux catégories
 * indépendantes avec leurs propres sessions de référence.
 *
 * Lecture seule — zéro impact sur les données.
 */

import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from '../../core/db/database'
import { useHabitudes } from './useHabitudes'
import type { HabitBatchCooking } from '../types'

export interface AnticipationBatch {
  actif: boolean
  intervalleJours: number
  derniereDateSession: string | null   // "YYYY-MM-DD" ou null si jamais fait
  prochaineDate: Date | null
  joursRestants: number | null         // négatif = dépassé, null = aucune session
  enRetard: boolean
}

export interface BatchCookingAnticipaion {
  gouters: AnticipationBatch | null    // null = non configuré
  petitsDej: AnticipationBatch | null
}

function calcAnticipation(
  derniereSession: { dateSession: string } | null | undefined,
  config: HabitBatchCooking | undefined,
): AnticipationBatch | null {
  if (!config) return null

  const derniereDateSession = derniereSession?.dateSession ?? null

  const prochaineDate = derniereDateSession
    ? new Date(new Date(derniereDateSession + 'T00:00:00').getTime() + config.intervalleJours * 86400000)
    : null

  const joursRestants = prochaineDate
    ? Math.ceil((prochaineDate.getTime() - Date.now()) / 86400000)
    : null

  return {
    actif: config.actif,
    intervalleJours: config.intervalleJours,
    derniereDateSession,
    prochaineDate,
    joursRestants,
    enRetard: joursRestants !== null ? joursRestants < 0 : false,
  }
}

export function useBatchCookingAnticipaion(): BatchCookingAnticipaion {
  const habitudes = useHabitudes()

  // Dernière session terminée de catégorie goûters
  const derniereGouters = useLiveQuery(
    () => db.sessionsPreparation
      .orderBy('dateSession').reverse()
      .filter(s => s.statut === 'terminee' && !s.deletedAt && s.categorieSession === 'gouters')
      .first(),
    []
  )

  // Dernière session terminée de catégorie petits-déjeuners
  const dernierePetitsDej = useLiveQuery(
    () => db.sessionsPreparation
      .orderBy('dateSession').reverse()
      .filter(s => s.statut === 'terminee' && !s.deletedAt && s.categorieSession === 'petits_dej')
      .first(),
    []
  )

  return useMemo(() => ({
    gouters:   calcAnticipation(derniereGouters,   habitudes.batchGouters),
    petitsDej: calcAnticipation(dernierePetitsDej, habitudes.batchPetitsDej),
  }), [derniereGouters, dernierePetitsDej, habitudes.batchGouters, habitudes.batchPetitsDej])
}
