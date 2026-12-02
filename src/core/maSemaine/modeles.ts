/**
 * « Ma semaine » — modèles de journée (table modelesJournee, synchronisée).
 * Remplis au premier lancement avec exactement les blocs du prototype ; ensuite
 * modifiables dans Paramètres (heure, titre, texte). Identifiants stables : deux
 * appareils créent le même modèle, jamais deux copies, et un modèle modifié
 * n'est jamais réécrit.
 */
import { db } from '../db/database'
import { newEntity, withUpdate } from '../db/helpers'
import { typeDeJour } from '../../shared/utils/calendrierScolaire'
import { ZONES_PAR_DEFAUT } from './contenus'
import type { BlocJournee, FamilleBloc, ModeleJournee, TypeModele } from '../../shared/types'

type B = [string, string, FamilleBloc, string, string, string, Partial<BlocJournee>?]
const blocs = (prefixe: string, l: B[]): BlocJournee[] =>
  l.map(([debut, fin, famille, icone, titre, texte, extra], i) => ({
    id: `${prefixe}-${String(i + 1).padStart(2, '0')}`, debut, ...(fin ? { fin } : {}), famille, icone, titre, texte, ...extra,
  }))

const ECOLE: B[] = [
  ['07:00', '08:30', 'enfants', 'sunrise', 'Matin', 'Petit-déjeuner, préparation, école.'],
  ['08:30', '08:45', 'maison', 'basket', 'Lancer la machine', 'Et vider le lave-vaisselle. 15 minutes, puis au travail.'],
  ['08:45', '11:45', 'travail', 'laptop', 'Travail', 'Ton créneau le plus concentré. On n’y touche pas.'],
  ['11:45', '13:30', 'enfants', 'utensils', 'Midi avec eux', 'Les chercher, déjeuner, retour à l’école.'],
  ['13:30', '14:15', 'maison', 'broom', 'Ménage du quotidien', '', { special: 'menage-quotidien', lien: 'menage' }],
  ['14:15', '14:45', 'maison', 'sparkle', 'Zone du jour', 'Le grand nettoyage d’une seule pièce.', { special: 'zone', lien: 'menage' }],
  ['14:45', '15:15', 'moi', 'leaf', 'Temps pour moi', 'Sieste de 20 min, lecture, prière, ou un peu de travail en plus.'],
  ['15:15', '16:15', 'maison', 'pot', 'Préparer le dîner', 'Le dîner du jour. Le soir, tu n’as plus qu’à réchauffer.', { special: 'diner', lien: 'cuisine' }],
  ['16:30', '17:30', 'enfants', 'run', 'Se dépenser', '', { special: 'sortie', lien: 'activites' }],
  ['17:30', '18:00', 'enfants', 'puzzle', 'Goûter et jeux calmes', 'En autonomie pendant que tu réchauffes le dîner.'],
  ['18:00', '18:30', 'enfants', 'bath', 'Bain', ''],
  ['18:30', '19:00', 'enfants', 'utensils', 'Dîner', '', { special: 'diner', lien: 'cuisine' }],
  ['19:00', '19:30', 'enfants', 'heart', 'Mon moment avec Maman', '10 minutes chacun, l’un après l’autre, ordre alterné chaque jour. Celui qui attend choisit : sa Tonie ou la boîte d’attente, avec le sablier en vue. Puis jeu calme tous ensemble.', { special: 'moment' }],
  ['19:30', '20:30', 'nuit', 'moon', 'Routine du coucher', 'Lumière éteinte vers 20 h 30 – 20 h 45 : ils ont fait la sieste à l’école.', { special: 'routine', lien: 'routines' }],
  ['20:45', '22:15', 'moi', 'chat', 'Soirée pour toi', 'Lancer le lave-vaisselle, puis dîner, discuter avec ton mari, un moment à deux.'],
  ['22:15', '', 'nuit', 'sleep', 'Au lit', 'Pour tenir le réveil du lendemain.'],
]

const maison = (semaine: boolean): B[] => [
  ['07:00', '08:00', 'enfants', 'sunrise', 'Lever et petit-déjeuner', 'Même heure que les jours d’école, à 30 min près.'],
  ['08:00', '09:30', 'enfants', 'abc', 'Jeux, atelier, maison', 'Machine lancée, lave-vaisselle vidé. Atelier sons ou nombres (10 min), 15 min de rangement ensemble.'],
  ['09:30', '11:30', 'enfants', 'run', 'Grande sortie', '', { special: 'sortie', lien: 'activites' }],
  ['12:00', '13:00', 'enfants', 'utensils', 'Déjeuner', ''],
  ['13:00', '14:00', 'moi', 'leaf', 'Temps calme', 'Eux dans leur chambre avec des livres. Toi, tu souffles.'],
  ...(semaine ? [['14:00', '14:30', 'enfants', 'heart', 'Mon moment avec Maman', '10 minutes chacun, l’un après l’autre. Celui qui attend est avec Papa, ou choisit sa Tonie ou la boîte d’attente.', { special: 'moment' }] as B] : []),
  [semaine ? '14:30' : '14:00', '15:30', 'enfants', 'palette', 'Activité à la maison', 'Cuisine ensemble, peinture, construction.', { lien: 'activites' }],
  ['15:30', '17:00', 'enfants', 'tree', 'Deuxième sortie ou jardin', 'Goûter dehors si possible.'],
  ['17:00', '18:00', 'maison', 'pot', 'Linge et dîner', 'Pliez le linge ensemble (ils trient les chaussettes), puis le dîner : ils t’aident ou jouent à côté.', { special: 'diner', lien: 'cuisine' }],
  ['18:00', '18:30', 'enfants', 'bath', 'Bain', ''],
  ['18:30', '19:00', 'enfants', 'utensils', 'Dîner', '', { special: 'diner', lien: 'cuisine' }],
  ['19:00', '19:30', 'enfants', 'teddy', 'Jeu calme ensemble', ''],
  ['19:30', '20:15', 'nuit', 'moon', 'Routine du coucher', 'Lumière éteinte à 20 h 15 : pas de sieste aujourd’hui, ils sont fatigués plus tôt.', { special: 'routine', lien: 'routines' }],
  ['20:30', '22:15', 'moi', 'chat', 'Soirée pour toi', 'Lancer le lave-vaisselle, puis un moment à deux.'],
  ['22:15', '', 'nuit', 'sleep', 'Au lit', ''],
]

export const ID_MODELE: Record<TypeModele, string> = {
  ecole: 'modele-ecole', 'maison-semaine': 'modele-maison-semaine', 'maison-weekend': 'modele-maison-weekend',
}

export function modelesParDefaut(): ModeleJournee[] {
  return [
    { ...newEntity<ModeleJournee>({ type: 'ecole', nom: 'Jour d’école', blocs: blocs('ecole', ECOLE), zones: { ...ZONES_PAR_DEFAUT } }), id: ID_MODELE.ecole },
    { ...newEntity<ModeleJournee>({ type: 'maison-semaine', nom: 'Maison, en semaine', blocs: blocs('maison-semaine', maison(true)) }), id: ID_MODELE['maison-semaine'] },
    { ...newEntity<ModeleJournee>({ type: 'maison-weekend', nom: 'Maison, le week-end', blocs: blocs('maison-weekend', maison(false)) }), id: ID_MODELE['maison-weekend'] },
  ]
}

/** Ajoute les modèles manquants, sans jamais réécrire un modèle existant. */
export async function assurerModelesJournee(): Promise<number> {
  const defaut = modelesParDefaut()
  const existants = await db.modelesJournee.bulkGet(defaut.map(m => m.id))
  const manquants = defaut.filter((_, i) => !existants[i])
  if (manquants.length) await db.modelesJournee.bulkAdd(manquants)
  return manquants.length
}

/** Modèle à utiliser pour un jour : École, Maison en semaine (lundi à vendredi), Maison le week-end. */
export function typeModele(date: Date): TypeModele {
  const t = typeDeJour(date)
  return t.type === 'ecole' ? 'ecole' : t.semaine ? 'maison-semaine' : 'maison-weekend'
}

/** Modifie un bloc : heure, titre, texte. Aucune autre option. */
export async function modifierBloc(modeleId: string, blocId: string, patch: Pick<Partial<BlocJournee>, 'debut' | 'fin' | 'titre' | 'texte'>): Promise<void> {
  const m = await db.modelesJournee.get(modeleId)
  if (!m) return
  const blocsMaj = m.blocs.map(b => (b.id === blocId ? { ...b, ...patch } : b))
    .sort((a, b) => a.debut.localeCompare(b.debut))
  await db.modelesJournee.update(modeleId, withUpdate<ModeleJournee>({ blocs: blocsMaj }))
}

export async function modifierZone(jour: string, zone: string): Promise<void> {
  const m = await db.modelesJournee.get(ID_MODELE.ecole)
  if (!m) return
  await db.modelesJournee.update(m.id, withUpdate<ModeleJournee>({ zones: { ...(m.zones ?? {}), [jour]: zone } }))
}

// ─── Durées ──────────────────────────────────────────────────────────────────
export const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
/** « 3 h », « 45 min », « 1 h 45 » (comme le prototype) */
export function duree(debut: string, fin?: string): string {
  if (!fin) return ''
  const m = minutes(fin) - minutes(debut)
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`
}
/** « 8 h 45 », « 14 h » */
export const heureAffichee = (t: string) => (t ? t.replace(':', ' h ').replace(' h 00', ' h') : '')

/** Répartition de la journée (sans la nuit), arrondie au quart d'heure à l'affichage. */
export function repartition(b: BlocJournee[]): Record<'travail' | 'maison' | 'enfants' | 'moi', number> {
  const r = { travail: 0, maison: 0, enfants: 0, moi: 0 }
  for (const x of b) if (x.fin && x.famille !== 'nuit') r[x.famille] += minutes(x.fin) - minutes(x.debut)
  return r
}
export function quartDHeure(m: number): string {
  const x = Math.round(m / 15) * 15
  return `${Math.floor(x / 60)} h${x % 60 ? ` ${x % 60}` : ''}`
}

/** Bloc en cours à une heure donnée (le dernier, sans fin, court jusqu'à minuit). */
export function blocEnCours(b: BlocJournee[], maintenant: number): BlocJournee | undefined {
  return b.find((x, i) => minutes(x.debut) <= maintenant && (x.fin ? maintenant < minutes(x.fin) : i === b.length - 1))
}
