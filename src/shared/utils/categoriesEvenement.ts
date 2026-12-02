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

/** Couleur et icône d'une catégorie, quand l'événement n'a pas de photo. */
export const APPARENCE_CATEGORIE: Record<CategorieEvenement, { fond: string; encre: string; icone: string }> = {
  rdv:          { fond: 'hsl(262, 45%, 92%)', encre: 'hsl(262, 40%, 40%)', icone: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z' },
  deplacement:  { fond: 'hsl(205, 60%, 90%)', encre: 'hsl(205, 50%, 34%)', icone: 'M3 17h18M6 17l2-6h8l2 6M8 11l1.5-4h5L16 11' },
  mariage:      { fond: 'hsl(340, 55%, 92%)', encre: 'hsl(340, 45%, 40%)', icone: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' },
  anniversaire: { fond: 'hsl(38, 85%, 89%)',  encre: 'hsl(30, 60%, 34%)',  icone: 'M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M12 12V9M12 6.5V6' },
  ecole:        { fond: 'hsl(140, 30%, 89%)', encre: 'hsl(150, 30%, 30%)', icone: 'M3 9l9-5 9 5-9 5-9-5zM7 11.5V16c0 1 2.2 2.5 5 2.5s5-1.5 5-2.5v-4.5' },
  ramadan:      { fond: 'hsl(230, 40%, 90%)', encre: 'hsl(230, 35%, 36%)', icone: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' },
  maison:       { fond: 'hsl(20, 70%, 90%)',  encre: 'hsl(18, 50%, 36%)',  icone: 'M4 11l8-6 8 6v9H4v-9zM10 20v-5h4v5' },
  famille:      { fond: 'hsl(275, 35%, 90%)', encre: 'hsl(275, 30%, 38%)', icone: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 20c0-3 2.2-5 5-5s5 2 5 5M13.5 20c.3-2.6 1.6-4 3.5-4 2.2 0 4 1.6 4 4' },
}
