/**
 * Catégories et modules de l'Agenda (prototype « Notre vie de famille »),
 * aux couleurs de Family OS (variables --ag-*, styles/agenda-palette.css).
 * Les événements existants n'ont pas de catégorie enregistrée : elle est
 * déduite de leur type à l'affichage. Aucune donnée existante n'est réécrite.
 */
import { positionCadrage } from '../../core/photos/bibliotheque'
import type { CategorieEvenement, Evenement, ModuleEvenement, TypeEvenement } from '../types'

export interface InfoCategorie {
  libelle: string
  icone: string
  /** Teinte de la palette (variables --ag-<teinte>-fond / -bord / -encre) */
  teinte: string
  /** Thème photo par défaut (bibliothèque intégrée) */
  /** Thème photo par défaut ; vide = pas de photo, l'icône suffit (Administratif, Rendez-vous, Travail, Santé) */
  theme: string
  /** Modules créés avec l'événement */
  modulesParDefaut: ModuleEvenement[]
}

export const CATEGORIES_EVENEMENT: Record<CategorieEvenement, InfoCategorie> = {
  // Ordre d'affichage du sélecteur (maquette validée le 03/12)
  famille: { libelle: 'Famille',             icone: 'heart',     teinte: 'violet',  theme: 'repas-familial',      modulesParDefaut: ['checklist', 'valises', 'prep', 'programme'] },
  enfants: { libelle: 'Enfants',             icone: 'teddy',     teinte: 'ambre',   theme: 'peinture',      modulesParDefaut: ['checklist', 'prep', 'programme'] },
  couple:  { libelle: 'Couple',              icone: 'star',      teinte: 'rose',    theme: 'diner-amoureux',       modulesParDefaut: ['checklist', 'idees', 'programme'] },
  moi:     { libelle: 'Pour moi',            icone: 'sun',       teinte: 'lavande', theme: 'detente',         modulesParDefaut: ['checklist'] },
  sorties: { libelle: 'Sorties & loisirs',   icone: 'tree',      teinte: 'vert',    theme: 'nature',       modulesParDefaut: ['checklist', 'prep', 'programme', 'budget'] },
  maison:  { libelle: 'Maison & cosy',       icone: 'home',      teinte: 'orange',  theme: 'cocooning',         modulesParDefaut: ['checklist', 'courses', 'idees', 'programme', 'invites'] },
  mariage: { libelle: 'Mariage & fête',      icone: 'rings',     teinte: 'rose',    theme: 'soiree-festive',      modulesParDefaut: ['checklist', 'valises', 'prep', 'programme', 'budget'] },
  anniv:   { libelle: 'Anniversaire',        icone: 'cake',      teinte: 'ambre',   theme: 'gateau-anniversaire', modulesParDefaut: ['checklist', 'invites', 'courses', 'idees', 'programme', 'budget'] },
  voyage:  { libelle: 'Voyages & déplacements', icone: 'car',    teinte: 'ciel',    theme: 'valises',       modulesParDefaut: ['checklist', 'valises', 'prep', 'programme', 'budget'] },
  ramadan: { libelle: 'Spiritualité & fêtes religieuses', icone: 'moon', teinte: 'lavande', theme: 'ramadan', modulesParDefaut: ['checklist', 'courses', 'programme', 'idees'] },
  ecole:   { libelle: 'École',               icone: 'school',    teinte: 'vert',    theme: 'rentree',    modulesParDefaut: ['checklist', 'prep'] },
  sante:   { libelle: 'Santé',               icone: 'sante',     teinte: 'ciel',    theme: '',        modulesParDefaut: [] },
  admin:   { libelle: 'Administratif',       icone: 'doc',       teinte: 'gris',    theme: '',          modulesParDefaut: ['checklist'] },
  travail: { libelle: 'Travail & projets',   icone: 'briefcase', teinte: 'gris',    theme: '',          modulesParDefaut: ['checklist', 'programme'] },
  rdv:     { libelle: 'Rendez-vous',         icone: 'clock',     teinte: 'gris',    theme: '',          modulesParDefaut: [] },
}

/** Catégories « légères » : la fiche reste simple tant qu'aucun espace n'est ajouté. */
export const CATEGORIES_LEGERES: CategorieEvenement[] = ['rdv', 'sante', 'admin']

export const MODULES: Record<ModuleEvenement, { libelle: string; icone: string; teinte: string }> = {
  // Refonte v2 (arbitrage 5) : deux mots distincts, aucune donnée ne bouge
  checklist: { libelle: 'Préparatifs',  icone: 'todo',    teinte: 'lavande' },
  valises:   { libelle: 'Valises',      icone: 'luggage', teinte: 'ciel' },
  prep:      { libelle: 'À préparer & emporter', icone: 'box', teinte: 'orange' },
  courses:   { libelle: 'Courses',      icone: 'basket',  teinte: 'vert' },
  invites:   { libelle: 'Invités',      icone: 'users',   teinte: 'violet' },
  idees:     { libelle: 'Idées & déco', icone: 'sparkle', teinte: 'rose' },
  programme: { libelle: 'Programme',    icone: 'clock',   teinte: 'ambre' },
  budget:    { libelle: 'Budget',       icone: 'wallet',  teinte: 'gris' },
}
export const ORDRE_MODULES = Object.keys(MODULES) as ModuleEvenement[]

/** Les 5 teintes des avatars, dans l'ordre. */
export const TEINTES_AVATARS = ['lavande', 'ciel', 'vert', 'rose', 'ambre']

/** Style d'une teinte : fond transparent, contour, texte foncé (comme « Faire / Acheter / Planifier »). */
export function styleTeinte(teinte: string): { background: string; borderColor: string; color: string } {
  return { background: `var(--ag-${teinte}-fond)`, borderColor: `var(--ag-${teinte}-bord)`, color: `var(--ag-${teinte}-encre)` }
}

/** Catégories discrètes par défaut (une ligne discrète dans l'agenda). */
export const CATEGORIES_DISCRETES_PAR_DEFAUT: CategorieEvenement[] = ['ramadan']

/** Anciennes clés (phases 2 et 3) → clés du prototype. */
const ANCIENNES: Record<string, CategorieEvenement> = { deplacement: 'voyage', anniversaire: 'anniv' }

/** Correspondance par défaut des anciens types (décision E1 de l'audit, option b). */
const PAR_TYPE: Record<TypeEvenement, CategorieEvenement> = {
  rendez_vous: 'rdv', medical: 'rdv', rappel: 'rdv', anniversaire: 'anniv', sortie: 'famille', evenement: 'famille',
}

/** Catégorie d'un événement : celle choisie, sinon celle déduite de son type. */
export function categorieEvenement(e: Pick<Evenement, 'categorie' | 'type'>): CategorieEvenement {
  const c = e.categorie as string | undefined
  if (c && c in CATEGORIES_EVENEMENT) return c as CategorieEvenement
  if (c && ANCIENNES[c]) return ANCIENNES[c]
  return PAR_TYPE[e.type] ?? 'famille'
}

/** Un événement est discret s'il a été marqué, ou si sa catégorie l'est par défaut. */
export function estDiscret(e: Pick<Evenement, 'categorie' | 'type' | 'discret'>): boolean {
  return e.discret ?? CATEGORIES_DISCRETES_PAR_DEFAUT.includes(categorieEvenement(e))
}

/** Cadrage de la photo (object-position). */
export const CADRAGES = { haut: '50% 15%', centre: '50% 50%', bas: '50% 85%' } as const
export function positionPhoto(e: Pick<Evenement, 'photoFocus' | 'photoCadrage'>): string {
  return positionCadrage(e.photoCadrage, CADRAGES[e.photoFocus ?? 'centre'] ?? CADRAGES.centre)
}
