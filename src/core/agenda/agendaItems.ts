/**
 * FAMILY OS — Projection de l'Agenda (phase 2)
 *
 * L'Agenda est une projection, pas un entrepôt : il AFFICHE des éléments venant
 * de plusieurs modules sans en créer de copie. Chaque élément garde son type et
 * son identifiant d'origine ; une modification est toujours faite dans le
 * module propriétaire.
 *
 *   événements (avec leurs répétitions) · vacances et jours fériés · repas des
 *   menus · tâches avec échéance · activités planifiées des enfants
 *
 * `projeterAgenda` est une fonction pure (testée) ; `getAgendaItems` lit la base.
 */
import { db } from '../db/database'
import { estBib, photoPourRang } from '../photos/bibliotheque'
import { photoAffichee } from '../photos/photoEvenement'
import type { CategorieEvenement, ElementEvenement, Evenement, Menu, MenuSlot, PlanificationActivite, Tache, TypeRepas } from '../../shared/types'
import { categorieEvenement, estDiscret } from '../../shared/utils/categoriesEvenement'
import { periodesScolaires } from '../../shared/utils/calendrierScolaire'
import { getNocesLabel } from '../../shared/utils/noces'

export type SourceAgenda = 'evenement' | 'periode' | 'ferie' | 'repas' | 'tache' | 'activite' | 'preparer' | 'programme'

export interface ItemAgenda {
  /** Clé unique de l'élément affiché (source, identifiant d'origine, jour) */
  cle: string
  source: SourceAgenda
  /** Identifiant dans le module propriétaire (null pour les vacances et fériés, calculés) */
  sourceId: string | null
  /** Jour affiché, au format AAAA-MM-JJ (heure locale) */
  date: string
  /** Dernier jour pour un élément sur plusieurs jours (inclus) */
  dateFin?: string
  titre: string
  heure?: string
  heureFin?: string
  lieu?: string
  categorie?: CategorieEvenement
  couleur?: string
  photoId?: string
  discret: boolean
  /** Repas : type de repas ; tâche : faite ou non */
  repas?: TypeRepas
  fait?: boolean
  /** Tâche, élément à préparer ou étape de programme : l'événement auquel il appartient */
  evenementId?: string
  /** Événement : cadrage de la photo */
  photoFocus?: Evenement['photoFocus']
  /** Événement : point d'intérêt de la photo (cadrage libre) */
  photoCadrage?: Evenement['photoCadrage']
  note?: string
}

export interface SourcesAgenda {
  evenements: Evenement[]
  taches: Tache[]
  menus: Menu[]
  menuSlots: MenuSlot[]
  recettes: { id: string; nom: string }[]
  planifications: PlanificationActivite[]
  activites: { id: string; nom: string }[]
  /** Éléments datés « À préparer » et « Programme » des événements */
  elements?: ElementEvenement[]
}

// ─── Dates en heure locale (jamais toISOString, qui passe en UTC) ────────────

export function jourISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function depuisISO(iso: string): Date {
  const [a, m, j] = iso.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, j)
}
export function ajouterJours(iso: string, n: number): string {
  const d = depuisISO(iso); d.setDate(d.getDate() + n); return jourISO(d)
}
function joursEntre(debut: string, fin: string): number {
  return Math.round((depuisISO(fin).getTime() - depuisISO(debut).getTime()) / 86400000)
}
function heureDe(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// ─── Répétitions d'un événement ──────────────────────────────────────────────

const NB_MAX_OCCURRENCES = 1000

/**
 * Jours de début des occurrences d'un événement entre `debut` et `fin` (inclus).
 * Un anniversaire (répété chaque année) apparaît aussi les années précédant la
 * date enregistrée ; les autres répétitions commencent à leur date de début.
 */
export function occurrences(e: Evenement, debut: string, fin: string): string[] {
  // Refonte v2 (étape 7) : une occurrence déplacée apparaît à sa nouvelle date
  const dep = e.regleRecurrence?.deplacements
  if (!dep || !Object.keys(dep).length) return naturelles(e, debut, fin)
  const r = naturelles(e, debut, fin).filter(d => !(d in dep))
  for (const [prevue, nouvelle] of Object.entries(dep)) {
    if (nouvelle >= debut && nouvelle <= fin && naturelles(e, prevue, prevue).length) r.push(nouvelle)
  }
  return [...new Set(r)].sort()
}

/** Occurrences prévues par la règle, sans les déplacements. */
function naturelles(e: Evenement, debut: string, fin: string): string[] {
  const depart = jourISO(new Date(e.dateDebut))
  const regle = e.regleRecurrence
  if (!e.recurrence && !regle) return depart >= debut && depart <= fin ? [depart] : []

  const frequence = regle?.frequence ?? e.frequence ?? 'annuelle'
  const intervalle = Math.max(1, regle?.intervalle ?? 1)
  const exceptions = new Set(regle?.exceptions ?? [])
  const finRegle = regle?.dateFinRecurrence?.slice(0, 10)
  const debutRegle = regle?.dateDebutRecurrence?.slice(0, 10) ?? depart
  const toutesLesAnnees = frequence === 'annuelle' && e.type === 'anniversaire' && !regle
  const premier = toutesLesAnnees ? debut : debutRegle
  const dernier = finRegle && finRegle < fin ? finRegle : fin
  const resultat: string[] = []
  const garder = (iso: string, rang: number) => {
    if (regle?.maxOccurrences && rang >= regle.maxOccurrences) return false
    if (iso >= debut && iso <= dernier && iso >= premier && !exceptions.has(iso)) resultat.push(iso)
    return true
  }

  const d0 = depuisISO(depart)
  if (frequence === 'annuelle') {
    const anneeDepart = toutesLesAnnees ? depuisISO(debut).getFullYear() : d0.getFullYear()
    for (let a = anneeDepart, rang = 0; a <= depuisISO(dernier).getFullYear(); a += intervalle, rang++) {
      // 29 février : le 28 les années non bissextiles
      const jour = Math.min(d0.getDate(), new Date(a, d0.getMonth() + 1, 0).getDate())
      if (!garder(jourISO(new Date(a, d0.getMonth(), jour)), rang)) break
    }
  } else if (frequence === 'mensuelle') {
    for (let k = 0, rang = 0; k < NB_MAX_OCCURRENCES; k += intervalle, rang++) {
      const mois = new Date(d0.getFullYear(), d0.getMonth() + k, 1)
      if (jourISO(mois) > dernier) break
      let jour: Date
      if (regle?.typeMensuel === 'positionSemaine' && regle.positionSemaine && regle.jourDeSemaine !== undefined) {
        jour = positionDansMois(mois.getFullYear(), mois.getMonth(), regle.positionSemaine, regle.jourDeSemaine)
      } else {
        const j = regle?.jourFixe ?? d0.getDate()
        jour = new Date(mois.getFullYear(), mois.getMonth(), Math.min(j, new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate()))
      }
      if (!garder(jourISO(jour), rang)) break
    }
  } else {
    // quotidienne ou hebdomadaire : jour par jour depuis le départ
    const jours = frequence === 'hebdomadaire' ? (regle?.joursHebdo?.length ? regle.joursHebdo : [d0.getDay()]) : null
    const lundiDepart = depuisISO(depart); lundiDepart.setDate(lundiDepart.getDate() - ((lundiDepart.getDay() + 6) % 7))
    let rang = 0
    for (let iso = depart; iso <= dernier && rang < NB_MAX_OCCURRENCES * 10; iso = ajouterJours(iso, 1)) {
      const d = depuisISO(iso)
      if (jours) {
        if (!jours.includes(d.getDay())) continue
        const semaines = Math.floor(joursEntre(jourISO(lundiDepart), iso) / 7)
        if (semaines % intervalle !== 0) continue
      } else if (joursEntre(depart, iso) % intervalle !== 0) continue
      if (!garder(iso, rang)) break
      rang++
    }
  }
  return resultat
}

function positionDansMois(annee: number, mois: number, position: number, jourSemaine: number): Date {
  if (position === -1) {
    const d = new Date(annee, mois + 1, 0)
    while (d.getDay() !== jourSemaine) d.setDate(d.getDate() - 1)
    return d
  }
  const d = new Date(annee, mois, 1)
  while (d.getDay() !== jourSemaine) d.setDate(d.getDate() + 1)
  d.setDate(d.getDate() + 7 * (position - 1))
  return d
}

/** Titre d'une occurrence : les noces de mariage changent de nom chaque année. */
export function titreOccurrence(e: Evenement, iso: string): string {
  const m = (e.description ?? '').match(/mariage:(\d{4})/)
  if (!m) return e.titre
  const ans = depuisISO(iso).getFullYear() - parseInt(m[1], 10)
  return `${getNocesLabel(ans)} ♥ (${ans} ans)`
}

function normaliser(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase()
}

// ─── Projection ──────────────────────────────────────────────────────────────

const JOURS_MENU = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const

export function projeterAgenda(s: SourcesAgenda, debut: string, fin: string): ItemAgenda[] {
  const items: ItemAgenda[] = []
  const vivant = (x: { deletedAt?: unknown; archive?: unknown }) => !x.deletedAt && !x.archive

  // 1. Événements, une ligne par occurrence, sans doublon : deux événements de
  //    même titre au même jour et à la même heure n'en font qu'un
  const vus = new Set<string>()
  for (const e of s.evenements.filter(vivant).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))) {
    const debutEvt = new Date(e.dateDebut)
    const duree = e.dateFin ? Math.max(0, joursEntre(jourISO(debutEvt), jourISO(new Date(e.dateFin)))) : 0
    // une occurrence qui commence avant la période mais la recouvre compte aussi
    for (const jour of occurrences(e, ajouterJours(debut, -duree), fin)) {
      const titre = titreOccurrence(e, jour)
      const heure = e.journeeEntiere ? undefined : (e.heureDebut ?? heureDe(debutEvt))
      const signature = `${normaliser(titre)}|${jour}|${heure ?? ''}`
      if (vus.has(signature)) continue
      vus.add(signature)
      items.push({
        cle: `evenement:${e.id}:${jour}`, source: 'evenement', sourceId: e.id,
        date: jour, dateFin: duree ? ajouterJours(jour, duree) : undefined,
        titre, heure, heureFin: e.journeeEntiere ? undefined : e.heureFin, lieu: e.lieu, categorie: categorieEvenement(e), couleur: e.couleur, photoId: (p => (estBib(p) ? photoPourRang(p, occurrences(e, jourISO(debutEvt), jour).length - 1) : p))(photoAffichee(e)), photoFocus: e.photoFocus, photoCadrage: e.photoCadrage,
        discret: estDiscret(e),
      })
    }
  }

  // 2. Vacances scolaires et jours fériés : importés dans l'Agenda (événements
  //    discrets « vacances-… » / « ferie-… ») ; la liste du code ne sert qu'en secours
  const importes = s.evenements.some(e => e.id.startsWith('vacances-') || e.id.startsWith('ferie-'))
  for (const p of importes ? [] : periodesScolaires(debut, fin)) {
    items.push({
      cle: `${p.type}:${p.debut}`, source: p.type, sourceId: null,
      date: p.debut < debut ? debut : p.debut, dateFin: p.fin > p.debut ? p.fin : undefined,
      titre: p.label, discret: true,
    })
  }

  // 3. Repas : le menu le plus récent couvrant chaque semaine
  const recettes = new Map(s.recettes.map(r => [r.id, r.nom]))
  const menuParLundi = new Map<string, Menu>()
  for (const m of s.menus.filter(vivant)) {
    const lundi = m.dateDebut?.slice(0, 10)
    if (!lundi) continue
    const actuel = menuParLundi.get(lundi)
    if (!actuel || (m.valide && !actuel.valide) || (m.valide === actuel.valide && +new Date(m.updatedAt) > +new Date(actuel.updatedAt))) {
      menuParLundi.set(lundi, m)
    }
  }
  const repasVus = new Set<string>()
  for (const [lundi, menu] of menuParLundi) {
    for (const slot of s.menuSlots.filter(sl => vivant(sl) && sl.menu === menu.id && sl.jour && sl.repas)) {
      const jour = ajouterJours(lundi, JOURS_MENU.indexOf(slot.jour!))
      if (jour < debut || jour > fin) continue
      const titre = (slot.recette && recettes.get(slot.recette)) || slot.descriptionLibre?.trim()
      if (!titre || repasVus.has(`${jour}|${slot.repas}`)) continue
      repasVus.add(`${jour}|${slot.repas}`)
      items.push({ cle: `repas:${slot.id}:${jour}`, source: 'repas', sourceId: slot.id, date: jour, titre, repas: slot.repas, discret: false })
    }
  }

  // 4. Tâches avec une échéance dans la période (les sous-tâches restent dans leur tâche)
  for (const t of s.taches.filter(t => vivant(t) && t.dateEcheance && !t.parentTache)) {
    const jour = jourISO(new Date(t.dateEcheance!))
    if (jour < debut || jour > fin) continue
    items.push({
      cle: `tache:${t.id}:${jour}`, source: 'tache', sourceId: t.id, date: jour, titre: t.titre,
      heure: t.heureRappel, fait: t.statut === 'fait', discret: false, evenementId: t.evenementAssocie,
    })
  }

  // 5. Activités planifiées des enfants
  const activites = new Map(s.activites.map(a => [a.id, a.nom]))
  for (const p of s.planifications.filter(p => vivant(p) && p.datePrevue && p.statut !== 'annulee')) {
    const jour = p.datePrevue.slice(0, 10)
    if (jour < debut || jour > fin) continue
    items.push({
      cle: `activite:${p.id}:${jour}`, source: 'activite', sourceId: p.id, date: jour,
      titre: activites.get(p.activite) ?? 'Activité', heure: p.heurePrevue, fait: p.statut === 'realisee', discret: false,
    })
  }

  // 6. Éléments d'événement datés : « À préparer » (tâches datées) et étapes du Programme
  const evenementsVivants = new Set(s.evenements.filter(vivant).map(e => e.id))
  for (const x of (s.elements ?? []).filter(x => vivant(x) && x.date && evenementsVivants.has(x.evenementId))) {
    if (x.date! < debut || x.date! > fin) continue
    if (x.type === 'prep') items.push({ cle: `preparer:${x.id}`, source: 'preparer', sourceId: x.id, date: x.date!, titre: x.texte, fait: (x.st ?? 0) === 2, discret: false, evenementId: x.evenementId })
    if (x.type === 'programme') items.push({ cle: `programme:${x.id}`, source: 'programme', sourceId: x.id, date: x.date!, titre: x.texte, heure: x.time, note: x.note, discret: false, evenementId: x.evenementId })
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.heure ?? '').localeCompare(b.heure ?? ''))
}

/** Éléments d'un jour (y compris ceux qui durent plusieurs jours et le recouvrent). */
export function itemsDuJour(items: ItemAgenda[], jour: string): ItemAgenda[] {
  return items.filter(i => i.date === jour || (i.dateFin !== undefined && i.date <= jour && i.dateFin >= jour))
}

/** Lit les modules propriétaires et renvoie la projection de la période. */
export async function getAgendaItems(debut: string, fin: string): Promise<ItemAgenda[]> {
  const [evenements, taches, menus, menuSlots, planifications] = await Promise.all([
    db.evenements.toArray(),
    db.taches.where('dateEcheance').between(depuisISO(ajouterJours(debut, -1)), depuisISO(ajouterJours(fin, 2)), true, false).toArray(),
    db.menus.toArray(),
    db.menuSlots.toArray(),
    db.planificationsActivites.where('datePrevue').between(debut, fin, true, true).toArray(),
  ])
  // Seulement les noms utiles (les recettes portent leurs photos : on ne les charge pas toutes)
  const idsRecettes = [...new Set(menuSlots.map(m => m.recette).filter((x): x is string => !!x))]
  const idsActivites = [...new Set(planifications.map(p => p.activite))]
  const elements = await db.elementsEvenement.where('date').between(debut, fin, true, true).toArray()
  const [recettes, activites] = await Promise.all([
    db.recettes.bulkGet(idsRecettes).then(r => r.filter(Boolean).map(x => ({ id: x!.id, nom: x!.nom }))),
    db.activites.bulkGet(idsActivites).then(a => a.filter(Boolean).map(x => ({ id: x!.id, nom: x!.nom }))),
  ])
  return projeterAgenda({ evenements, taches, menus, menuSlots, recettes, planifications, activites, elements } as SourcesAgenda, debut, fin)
}
