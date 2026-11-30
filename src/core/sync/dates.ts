/**
 * Normalisation des dates reçues du cloud.
 *
 * Supabase stocke les données en JSON : les Date y redeviennent des chaînes ISO.
 * On les retransforme en Date, mais seulement :
 *  - pour les champs déclarés Date dans les types (liste ci-dessous, par table) ;
 *  - quand la valeur est une date-heure ISO complète. Les dates « AAAA-MM-JJ »
 *    sont laissées telles quelles : plusieurs écrans les comparent comme du texte
 *    (menus.dateDebut, humeurs.date, souvenirs.date…).
 */

const COMMUNS = ['createdAt', 'updatedAt', 'deletedAt']

const PAR_TABLE: Record<string, string[]> = {
  evenements:     ['dateDebut', 'dateFin'],
  taches:         ['dateEcheance', 'completeeLe', 'dateReference', 'skippedUntil'],
  coursesItems:   ['dateAjout'],
  parametresSync: ['derniereModification'],
  pieces:         ['dernierEntretien'],
  selfCareItems:  ['derniereExecution'],
}

const ISO_DATE_HEURE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/

export function reviveDates<T extends Record<string, unknown>>(table: string, record: T): T {
  const champs = [...COMMUNS, ...(PAR_TABLE[table] ?? [])]
  let copie: Record<string, unknown> | null = null
  for (const champ of champs) {
    const v = record[champ]
    if (typeof v !== 'string' || !ISO_DATE_HEURE.test(v)) continue
    const d = new Date(v)
    if (isNaN(d.getTime())) continue
    copie ??= { ...record }
    copie[champ] = d
  }
  return (copie ?? record) as T
}
