/**
 * Séries d'événements (refonte Agenda v2, étape 7).
 *
 * - Une occurrence se déplace (`regleRecurrence.deplacements`) ou se retire
 *   (`exceptions`) sans toucher aux autres.
 * - « Ce jour et les suivants » coupe la série : l'ancienne s'arrête la veille,
 *   une nouvelle commence ce jour-là (aucun champ nouveau).
 * - Une occurrence est toujours repérée par sa date PRÉVUE (`origine`), même
 *   déplacée : ses préparatifs (`taches.occurrence`) la suivent.
 */
import type { Evenement, Tache } from '../../shared/types'
import type { RegleRecurrence } from '../../shared/types/entities'
import { db } from '../db/database'
import { withUpdate } from '../db/helpers'
import { evenementService } from '../../modules/famille/services/evenementService'
import { ajouterJours, depuisISO, jourISO, occurrences } from './agendaItems'
import { dateRelative, reporterEcheances } from '../evenements/echeances'
import { ajouterTache } from '../evenements/ficheEvenement'

export type Repetition = 'non' | 'semaine' | '2semaines' | 'mois' | 'moisPosition' | 'annee' | 'perso'
export const REPETITIONS: { k: Exclude<Repetition, 'perso'>; libelle: string }[] = [
  { k: 'non', libelle: 'Jamais' }, { k: 'semaine', libelle: 'Chaque semaine' }, { k: '2semaines', libelle: 'Toutes les 2 semaines' },
  { k: 'mois', libelle: 'Chaque mois' }, { k: 'moisPosition', libelle: 'Chaque mois, même jour de semaine' }, { k: 'annee', libelle: 'Chaque année' },
]

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
/** Rang du jour dans le mois (1 à 4) ; la 5e semaine devient « le dernier » (-1). */
export function positionDuJour(debut: string): 1 | 2 | 3 | 4 | -1 {
  const n = Math.ceil(depuisISO(debut).getDate() / 7)
  return n >= 5 ? -1 : (n as 1 | 2 | 3 | 4)
}
/**
 * Libellé lisible d'un choix « Répéter » pour un jour de début donné :
 * « Chaque mois, le 16 », « Le 3e mercredi du mois » (scénario D : bibliothèque mensuelle).
 */
export function libelleRepetition(k: Exclude<Repetition, 'perso'>, debut: string): string {
  const d = depuisISO(debut)
  if (k === 'mois') return `Chaque mois, le ${d.getDate()}`
  if (k === 'moisPosition') {
    const p = positionDuJour(debut)
    return `Le ${p === -1 ? 'dernier' : p === 1 ? '1er' : `${p}e`} ${JOURS[d.getDay()]} du mois`
  }
  return REPETITIONS.find(x => x.k === k)!.libelle
}

export const estSerie = (e: Pick<Evenement, 'recurrence' | 'regleRecurrence'>) => !!(e.recurrence || e.regleRecurrence)
/** Seules les séries avec une règle se déplacent ou se coupent (pas les anniversaires d'origine). */
export const serieReglee = (e: Pick<Evenement, 'regleRecurrence'>) => !!e.regleRecurrence

/** Date prévue d'une occurrence affichée à `jour`. */
export function origineOccurrence(e: Pick<Evenement, 'regleRecurrence'>, jour: string): string {
  for (const [prevue, nouvelle] of Object.entries(e.regleRecurrence?.deplacements ?? {})) if (nouvelle === jour) return prevue
  return jour
}

/** Ce que propose le choix « Répéter » pour une règle existante. */
export function repetitionDe(e: Pick<Evenement, 'recurrence' | 'regleRecurrence' | 'frequence'>): Repetition {
  const r = e.regleRecurrence
  if (!estSerie(e)) return 'non'
  if (!r) return e.frequence === 'annuelle' || !e.frequence ? 'annee' : 'perso'
  if (!r.maxOccurrences && r.frequence === 'mensuelle' && r.intervalle === 1 && r.typeMensuel === 'positionSemaine') return 'moisPosition'
  const simple = !r.maxOccurrences && (r.joursHebdo?.length ?? 0) <= 1 && r.typeMensuel !== 'positionSemaine'
  if (!simple) return 'perso'
  if (r.frequence === 'hebdomadaire') return r.intervalle === 2 ? '2semaines' : r.intervalle === 1 ? 'semaine' : 'perso'
  if (r.intervalle !== 1) return 'perso'
  return r.frequence === 'mensuelle' ? 'mois' : r.frequence === 'annuelle' ? 'annee' : 'perso'
}

/** Règle simple à partir du jour de début. Garde exceptions et déplacements donnés. */
export function regleSimple(rep: Exclude<Repetition, 'non' | 'perso'>, debut: string, jusquau?: string, garder?: Pick<RegleRecurrence, 'exceptions' | 'deplacements'>): RegleRecurrence {
  const d = depuisISO(debut)
  const base = { dateDebutRecurrence: debut, ...(jusquau ? { dateFinRecurrence: jusquau } : {}), ...(garder?.exceptions?.length ? { exceptions: garder.exceptions } : {}), ...(garder?.deplacements && Object.keys(garder.deplacements).length ? { deplacements: garder.deplacements } : {}) }
  if (rep === 'semaine' || rep === '2semaines') return { frequence: 'hebdomadaire', intervalle: rep === 'semaine' ? 1 : 2, joursHebdo: [d.getDay()], ...base }
  if (rep === 'mois') return { frequence: 'mensuelle', intervalle: 1, typeMensuel: 'jourFixe', jourFixe: d.getDate(), ...base }
  if (rep === 'moisPosition') return { frequence: 'mensuelle', intervalle: 1, typeMensuel: 'positionSemaine', positionSemaine: positionDuJour(debut), jourDeSemaine: d.getDay(), ...base }
  return { frequence: 'annuelle', intervalle: 1, ...base }
}

/** Décale de `n` jours des clés de dates (exceptions, déplacements, préparatifs) quand toute la série bouge. */
const decaler = (d: string, n: number) => ajouterJours(d, n)
export function deplacementsDecales(r: RegleRecurrence | undefined, n: number): Pick<RegleRecurrence, 'exceptions' | 'deplacements'> {
  if (!r || !n) return { exceptions: r?.exceptions, deplacements: r?.deplacements }
  return {
    exceptions: r.exceptions?.map(d => decaler(d, n)),
    deplacements: r.deplacements ? Object.fromEntries(Object.entries(r.deplacements).map(([a, b]) => [decaler(a, n), decaler(b, n)])) : undefined,
  }
}
export async function decalerPreparatifs(evenementId: string, n: number): Promise<void> {
  if (!n) return
  const l = await db.taches.filter(t => t.evenementAssocie === evenementId && !!t.occurrence).toArray()
  for (const t of l) await db.taches.update(t.id, withUpdate<Tache>({ occurrence: decaler(t.occurrence!, n) }))
}

/** Déplace une seule occurrence. Revenir à la date prévue retire le déplacement. */
export async function deplacerOccurrence(e: Evenement, prevue: string, nouvelle: string): Promise<() => Promise<void>> {
  const avant = e.regleRecurrence!
  const dep = { ...(avant.deplacements ?? {}) }
  if (nouvelle === prevue) delete dep[prevue]; else dep[prevue] = nouvelle
  await evenementService.update(e.id, { regleRecurrence: { ...avant, deplacements: Object.keys(dep).length ? dep : undefined } })
  await reporterEcheances(e.id, jourISO(new Date(e.dateDebut)))
  return async () => { await evenementService.update(e.id, { regleRecurrence: avant }); await reporterEcheances(e.id, jourISO(new Date(e.dateDebut))) }
}

/** Retire une seule occurrence (ses préparatifs vont à la corbeille avec elle). */
export async function retirerOccurrence(e: Evenement, prevue: string): Promise<() => Promise<void>> {
  const avant = e.regleRecurrence!
  const dep = { ...(avant.deplacements ?? {}) }; delete dep[prevue]
  await evenementService.update(e.id, { regleRecurrence: { ...avant, exceptions: [...new Set([...(avant.exceptions ?? []), prevue])], deplacements: Object.keys(dep).length ? dep : undefined } })
  const taches = await db.taches.filter(t => t.evenementAssocie === e.id && t.occurrence === prevue && !t.deletedAt).toArray()
  const maintenant = new Date()
  for (const t of taches) await db.taches.update(t.id, withUpdate<Tache>({ deletedAt: maintenant }))
  return async () => {
    await evenementService.update(e.id, { regleRecurrence: avant })
    for (const t of taches) await db.taches.update(t.id, withUpdate<Tache>({ deletedAt: undefined }))
  }
}

/**
 * « Ce jour et les suivants » : la série s'arrête la veille de `jour` (date
 * prévue) et une nouvelle série commence ce jour-là avec `modifs`. Les
 * préparatifs des occurrences suivantes passent à la nouvelle série (rien
 * n'est copié). Renvoie l'identifiant de la nouvelle série.
 */
export async function couperSerie(e: Evenement, jour: string, modifs: { titre?: string; categorie?: Evenement['categorie']; heure?: string; lieu?: string; rep?: Exclude<Repetition, 'non' | 'perso'> }): Promise<string> {
  const r = e.regleRecurrence!
  const avant = (d: string) => d < jour
  const garder = (l?: string[]) => l?.filter(avant)
  const dep = Object.fromEntries(Object.entries(r.deplacements ?? {}).filter(([a]) => avant(a)))
  const depApres = Object.fromEntries(Object.entries(r.deplacements ?? {}).filter(([a]) => !avant(a)))
  // maxOccurrences : ce qu'il reste après la coupure
  const deja = r.maxOccurrences ? occurrences({ ...e, regleRecurrence: { ...r, deplacements: undefined, exceptions: undefined } }, jourISO(new Date(e.dateDebut)), ajouterJours(jour, -1)).length : 0
  await evenementService.update(e.id, {
    regleRecurrence: { ...r, dateFinRecurrence: ajouterJours(jour, -1), exceptions: garder(r.exceptions), deplacements: Object.keys(dep).length ? dep : undefined, ...(r.maxOccurrences ? { maxOccurrences: deja } : {}) },
  })
  const heure = modifs.heure ?? (e.journeeEntiere ? '' : (e.heureDebut ?? ''))
  const duree = e.dateFin ? Math.round((depuisISO(jourISO(new Date(e.dateFin))).getTime() - depuisISO(jourISO(new Date(e.dateDebut))).getTime()) / 864e5) : 0
  const garde = { exceptions: r.exceptions?.filter(d => !avant(d)), deplacements: depApres }
  const regle = modifs.rep ? regleSimple(modifs.rep, jour, r.dateFinRecurrence, garde)
    : { ...r, dateDebutRecurrence: jour, ...garde, ...(r.maxOccurrences ? { maxOccurrences: Math.max(1, r.maxOccurrences - deja) } : {}) }
  const id = await evenementService.create({
    titre: modifs.titre ?? e.titre, type: e.type, categorie: modifs.categorie ?? e.categorie, couleur: e.couleur, description: e.description,
    dateDebut: `${jour}T${heure || '00:00'}`, dateFin: duree ? `${ajouterJours(jour, duree)}T00:00` : '', journeeEntiere: !heure, heureDebut: heure || undefined, heureFin: e.heureFin,
    lieu: modifs.lieu ?? e.lieu, recurrence: true, frequence: regle.frequence, regleRecurrence: regle, notes: e.notes,
    personnesAssociees: e.personnesAssociees, contexteMedical: e.contexteMedical ?? false, alerteMinutes: e.alerteMinutes,
    modulesActifs: e.modulesActifs, photoId: e.photoId, theme: e.theme, photoCadrage: e.photoCadrage,
  } as Parameters<typeof evenementService.create>[0])
  const suivants = await db.taches.filter(t => t.evenementAssocie === e.id && !!t.occurrence && !avant(t.occurrence)).toArray()
  for (const t of suivants) await db.taches.update(t.id, withUpdate<Tache>({ evenementAssocie: id }))
  return id
}

/**
 * Préparatifs de l'occurrence précédente qui en a (pour « Reprendre ceux de la
 * dernière fois »). Rien n'est copié tant qu'on ne le demande pas.
 */
export async function preparatifsPrecedents(evenementId: string, occurrence: string): Promise<{ occurrence: string; taches: Tache[] } | null> {
  const l = await db.taches.filter(t => t.evenementAssocie === evenementId && !t.deletedAt && !t.archive && !!t.occurrence && t.occurrence < occurrence).toArray()
  if (!l.length) return null
  const derniere = l.reduce((m, t) => (t.occurrence! > m ? t.occurrence! : m), '')
  return { occurrence: derniere, taches: l.filter(t => t.occurrence === derniere).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)) }
}

/** Recrée ces préparatifs (non cochés) pour l'occurrence `vers`, affichée le `affichee`. */
export async function reprendrePreparatifs(evenementId: string, taches: Tache[], depuis: string, vers: string, affichee: string): Promise<string[]> {
  const ecart = Math.round((depuisISO(vers).getTime() - depuisISO(depuis).getTime()) / 864e5)
  const ids: string[] = []
  for (const t of taches) {
    const rel = typeof t.echeanceRelative === 'number' ? t.echeanceRelative : undefined
    const date = rel !== undefined ? dateRelative(affichee, rel) : t.dateEcheance ? ajouterJours(jourISO(new Date(t.dateEcheance)), ecart) : undefined
    ids.push(await ajouterTache(evenementId, t.titre, date, rel, vers))
  }
  return ids
}
