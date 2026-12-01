/**
 * Corbeille : une suppression est d'abord douce (deletedAt) et reste restaurable
 * 30 jours. Passé ce délai, l'élément est effacé de l'appareil (il reste marqué
 * supprimé dans le cloud), sauf les tables de JAMAIS_PURGES.
 */
import type Dexie from 'dexie'
import { db } from './database'
import { softDeleteFields } from './helpers'
import { ecrireDepuisCloud } from '../sync/syncService'

export const DUREE_CORBEILLE_JOURS = 30

/** Tables affichées dans la corbeille, avec leur libellé. */
export const TABLES_CORBEILLE: Record<string, string> = {
  recettes: 'Recettes',
  produits: 'Produits',
  coursesItems: 'Liste de courses',
  menus: 'Menus',
  taches: 'Tâches',
  evenements: 'Événements',
  pensees: 'Pensées',
  notes: 'Notes',
  souvenirs: 'Souvenirs',
  reunionsFamille: 'Réunions',
  activites: 'Activités',
  planificationsActivites: 'Activités planifiées',
  programmesPedagogiques: 'Programmes',
  projetsMaison: 'Projets maison',
  wishlistItems: 'Wishlist et achats',
  selfCareItems: 'Self care',
  routines: 'Routines',
  enveloppes: 'Budget : enveloppes',
  transactions: 'Budget : transactions',
  sortiesPersonnelles: 'Sorties',
  categoriesProduits: 'Rayons',
  categoriesRecettes: 'Catégories de recettes',
}

/**
 * Jamais effacés de l'appareil, même après 30 jours : les recettes, et tout ce
 * que d'autres éléments peuvent encore citer (un ingrédient garde le nom de son
 * produit, une tâche sa pièce…).
 */
const JAMAIS_PURGES = new Set([
  'recettes', 'recettesIngredients', 'produits', 'categoriesProduits', 'categoriesRecettes',
  'categoriesActivites', 'membres', 'enfants', 'pieces', 'tags',
])

function tsMs(v: unknown): number {
  if (v instanceof Date) return v.getTime()
  if (typeof v === 'string' || typeof v === 'number') return new Date(v).getTime() || 0
  return 0
}

export async function supprimer(table: string, id: string, database: Dexie = db): Promise<void> {
  await database.table(table).update(id, softDeleteFields())
}

/** Retire la marque de suppression. La date de modification est posée par le hook de synchronisation. */
export async function restaurer(table: string, id: string, database: Dexie = db): Promise<void> {
  await database.table(table).update(id, { deletedAt: undefined, archive: false })
}

export interface ElementCorbeille {
  table: string
  typeLibelle: string
  id: string
  libelle: string
  supprimeLe: Date
}

function libelleDe(r: Record<string, unknown>): string {
  for (const champ of ['nom', 'titre', 'prenom', 'label', 'contenu', 'texte', 'description', 'libelle']) {
    const v = r[champ]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return '(sans nom)'
}

/** Éléments supprimés depuis moins de 30 jours, du plus récent au plus ancien. */
export async function listerCorbeille(database: Dexie = db, maintenant = Date.now()): Promise<ElementCorbeille[]> {
  const limite = maintenant - DUREE_CORBEILLE_JOURS * 24 * 60 * 60 * 1000
  const out: ElementCorbeille[] = []
  for (const [table, typeLibelle] of Object.entries(TABLES_CORBEILLE)) {
    if (!database.tables.some(t => t.name === table)) continue
    const rows = await database.table(table)
      .filter((r: Record<string, unknown>) => !!r.deletedAt && tsMs(r.deletedAt) >= limite)
      .toArray()
    for (const r of rows as Record<string, unknown>[]) {
      out.push({ table, typeLibelle, id: String(r.id), libelle: libelleDe(r), supprimeLe: new Date(tsMs(r.deletedAt)) })
    }
  }
  return out.sort((a, b) => b.supprimeLe.getTime() - a.supprimeLe.getTime())
}

/**
 * Efface de l'appareil les éléments supprimés depuis plus de 30 jours.
 * Rien n'est renvoyé au cloud : l'élément y est déjà marqué supprimé.
 */
export async function purgerCorbeille(database: Dexie = db, maintenant = Date.now()): Promise<number> {
  const limite = maintenant - DUREE_CORBEILLE_JOURS * 24 * 60 * 60 * 1000
  let n = 0
  for (const t of database.tables) {
    if (JAMAIS_PURGES.has(t.name) || t.name === 'exportSnapshots' || t.name === 'parametresSync') continue
    const expires = await t
      .filter((r: Record<string, unknown>) => !!r.deletedAt && tsMs(r.deletedAt) < limite)
      .primaryKeys()
    if (!expires.length) continue
    await ecrireDepuisCloud(t, () => t.bulkDelete(expires))
    n += expires.length
  }
  return n
}
