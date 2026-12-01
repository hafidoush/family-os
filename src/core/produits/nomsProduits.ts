/**
 * Noms de produits : une seule règle de comparaison pour toute l'app (fusion,
 * création, recherche de doublons). Deux noms désignent le même produit s'ils
 * sont égaux sans tenir compte de la casse, des accents, de « œ », des
 * apostrophes, des tirets et de la ponctuation, ou s'ils ne diffèrent que par
 * un « s » ou un « x » final (singulier / pluriel).
 */

export function normaliserPourFusion(nom: string): string {
  return nom.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’']/g, ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[-–—()®,]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function memeNom(a: string, b: string): boolean {
  const x = normaliserPourFusion(a), y = normaliserPourFusion(b)
  return x === y || x === y + 's' || x === y + 'x' || y === x + 's' || y === x + 'x'
}

/**
 * Identifiant tiré du nom : deux appareils qui créent « curcuma » chacun de leur
 * côté obtiennent le même produit au lieu de deux doublons.
 */
export function idProduitPourNom(nom: string): string {
  const slug = normaliserPourFusion(nom).replace(/[^a-z0-9 ]/g, '').trim().replace(/ /g, '-')
  return `prod-${slug || 'sans-nom'}`
}
