/**
 * Catégories d'événement de l'Agenda (spec Agenda & Événements, phase 1, étape 7).
 *
 * Un seul modèle d'événement : la catégorie PROPOSE des modules, elle ne les
 * active pas. Les événements existants n'ont pas de catégorie enregistrée : elle
 * est déduite de leur `type` à l'affichage, et n'est enregistrée que lorsque
 * l'utilisatrice modifie l'événement. Aucune donnée existante n'est réécrite.
 */
import type { CategorieEvenement, Evenement, ModuleEvenement, TypeEvenement } from '../types'

export interface InfoCategorie {
  libelle: string
  modulesProposes: ModuleEvenement[]
}

export const CATEGORIES_EVENEMENT: Record<CategorieEvenement, InfoCategorie> = {
  rdv:          { libelle: 'Rendez-vous',     modulesProposes: [] },
  deplacement:  { libelle: 'Déplacement',     modulesProposes: ['checklist', 'valises', 'a_preparer'] },
  mariage:      { libelle: 'Mariage & fête',  modulesProposes: ['checklist', 'valises', 'budget'] },
  anniversaire: { libelle: 'Anniversaire',    modulesProposes: ['checklist', 'courses', 'invites', 'idees'] },
  ecole:        { libelle: 'École',           modulesProposes: ['checklist', 'a_preparer'] },
  ramadan:      { libelle: 'Ramadan',         modulesProposes: ['checklist', 'courses'] },
  maison:       { libelle: 'Maison & cosy',   modulesProposes: ['courses', 'idees', 'a_preparer'] },
  famille:      { libelle: 'Famille',         modulesProposes: ['checklist', 'invites'] },
}

/** Avant le Ramadan, seuls ces modules sont fonctionnels (spec). */
export const MODULES_FONCTIONNELS: ModuleEvenement[] = ['checklist', 'courses']

/** Catégories discrètes par défaut (une ligne discrète dans l'agenda). */
export const CATEGORIES_DISCRETES_PAR_DEFAUT: CategorieEvenement[] = ['ramadan']

/** Correspondance par défaut des anciens types (décision E1 de l'audit, option b). */
const PAR_TYPE: Record<TypeEvenement, CategorieEvenement> = {
  rendez_vous: 'rdv',
  medical: 'rdv',
  rappel: 'rdv',
  anniversaire: 'anniversaire',
  sortie: 'famille',
  evenement: 'famille',
}

/** Catégorie d'un événement : celle choisie, sinon celle déduite de son type. */
export function categorieEvenement(e: Pick<Evenement, 'categorie' | 'type'>): CategorieEvenement {
  return e.categorie ?? PAR_TYPE[e.type] ?? 'famille'
}

/** Un événement est discret s'il l'a été marqué, ou si sa catégorie l'est par défaut. */
export function estDiscret(e: Pick<Evenement, 'categorie' | 'type' | 'discret'>): boolean {
  return e.discret ?? CATEGORIES_DISCRETES_PAR_DEFAUT.includes(categorieEvenement(e))
}
