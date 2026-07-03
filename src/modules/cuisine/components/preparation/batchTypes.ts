export type BatchCategorie = 'gouters' | 'petits_dej' | 'desserts' | 'repas'

// IDs de catégories Dexie (seed.ts)
export const CAT_IDS_GOUTER    = ['cat-recette-gouter']
export const CAT_IDS_PETITDEJ  = ['cat-recette-petit-dejeuner']
export const CAT_IDS_DESSERT   = ['cat-recette-dessert']
export const CAT_IDS_REPAS     = ['cat-recette-plat-principal', 'cat-recette-soupe', 'cat-recette-entree', 'cat-recette-sauce', 'cat-recette-legumes-accompagnement']
export const CAT_IDS_NON_REPAS = [...CAT_IDS_GOUTER, ...CAT_IDS_PETITDEJ, ...CAT_IDS_DESSERT]

export function matchesBatchCategorie(
  r: { typePreparation?: string | null; categorie: string; archive?: boolean; deletedAt?: Date | string | null },
  categorie: BatchCategorie
): boolean {
  if (r.archive || r.deletedAt) return false
  if (categorie === 'gouters') {
    return r.typePreparation === 'gouter' || r.typePreparation === 'snack' || CAT_IDS_GOUTER.includes(r.categorie)
  }
  if (categorie === 'petits_dej') {
    return r.typePreparation === 'petit_dejeuner' || CAT_IDS_PETITDEJ.includes(r.categorie)
  }
  if (categorie === 'desserts') {
    return r.typePreparation === 'dessert' || CAT_IDS_DESSERT.includes(r.categorie)
  }
  // repas
  return (
    r.typePreparation === 'plat' ||
    CAT_IDS_REPAS.includes(r.categorie) ||
    (r.typePreparation == null && !CAT_IDS_NON_REPAS.includes(r.categorie))
  )
}

export const BATCH_CATEGORIES: {
  key: BatchCategorie
  label: string
  emoji: string
  description: string
}[] = [
  {
    key: 'gouters',
    label: 'Goûters',
    emoji: '🧁',
    description: 'Goûters et snacks maison',
  },
  {
    key: 'petits_dej',
    label: 'Petits-déjeuners',
    emoji: '🥐',
    description: 'Préparations pour les matins de la semaine',
  },
  {
    key: 'desserts',
    label: 'Desserts',
    emoji: '🍮',
    description: 'Gâteaux, tartes, crèmes et douceurs',
  },
  {
    key: 'repas',
    label: 'Repas',
    emoji: '🍲',
    description: 'Plats principaux pour la semaine',
  },
]

export function typesForCategorie(cat: BatchCategorie): Array<string | undefined | null> {
  if (cat === 'gouters')    return ['gouter', 'snack']
  if (cat === 'petits_dej') return ['petit_dejeuner']
  if (cat === 'desserts')   return ['dessert']
  return ['plat', undefined, null]
}

export function labelForCategorie(cat: BatchCategorie): string {
  return BATCH_CATEGORIES.find(c => c.key === cat)?.label ?? cat
}
