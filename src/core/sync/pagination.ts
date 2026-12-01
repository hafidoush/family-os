/**
 * Lecture paginée des tables Supabase.
 *
 * Supabase renvoie au plus 1 000 lignes par requête : on lit page par page, dans
 * un ordre stable (id), jusqu'à une page incomplète.
 *
 * Les tables lourdes (recettes avec leurs photos) peuvent dépasser le délai
 * maximal d'une requête quand Supabase est chargé. Dans ce cas, on réessaie la
 * même page en deux fois plus petit, jusqu'à 25 lignes, avant d'abandonner.
 */

export const PAGE_MAX = 1000
const PAGE_MIN = 25

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

function estDelaiDepasse(message: string): boolean {
  return /timeout|timed out|canceling statement/i.test(message)
}

export async function lireToutesLesPages<T>(
  requete: (from: number, to: number) => Page<T>,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const lignes: T[] = []
  let taille = PAGE_MAX
  let from = 0
  for (;;) {
    const { data, error } = await requete(from, from + taille - 1)
    if (error) {
      if (estDelaiDepasse(error.message) && taille > PAGE_MIN) {
        taille = Math.max(PAGE_MIN, Math.floor(taille / 2))
        continue
      }
      return { data: lignes, error }
    }
    lignes.push(...(data ?? []))
    if (!data || data.length < taille) return { data: lignes, error: null }
    from += taille
  }
}
