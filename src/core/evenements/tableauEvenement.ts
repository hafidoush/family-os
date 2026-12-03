/**
 * Tableau de bord d'un événement (refonte Agenda v2, étape 5) : une carte par
 * espace actif, avec un vrai compteur calculé depuis les tâches, les courses et
 * les éléments ; la prochaine action ; l'ajout intelligent. Rien n'est copié.
 */
import type { Evenement, ModuleEvenement, Tache } from '../../shared/types'
import { evenementService } from '../../modules/famille/services/evenementService'
import { ajouterAchat, ajouterElement, ajouterTache, elementsDuType, euros, modulesDe, supprimer, type ContenuEvenement } from './ficheEvenement'
import type { Routage } from './routageAjout'
import { trierProgramme } from './programme'
import { estMenu } from './inspirations'

export interface Carte {
  /** Grand chiffre (« 3 », « 64 € ») et son total éventuel (« / 5 ») */
  grand?: string
  sur?: string
  /** Barre de progression, 0 à 100 */
  pourcent?: number
  /** Une à trois lignes courtes */
  lignes: string[]
  /** Programme : étapes « 15:00 Accueil » */
  etapes?: { heure: string; texte: string }[]
  /** Inspirations : vignettes (photoId de la bibliothèque ou de l'appareil) */
  photos?: string[]
}

const pl = (n: number, s: string, p = `${s}s`) => `${n} ${n > 1 ? p : s}`
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

const jour = (d: Date | string | undefined) => {
  if (!d) return undefined
  const x = new Date(d)
  return Number.isNaN(x.getTime()) ? undefined : `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export function carteModule(m: ModuleEvenement, c: ContenuEvenement, e: Pick<Evenement, 'budget'>, aujourdhui = jour(new Date())!): Carte {
  switch (m) {
    case 'checklist': {
      const n = c.taches.length, f = c.taches.filter(t => t.statut === 'fait').length
      if (!n) return { lignes: ['Aucune tâche pour l’instant'] }
      return { grand: String(f), sur: `/ ${n}`, pourcent: pct(f, n), lignes: [f === n ? 'Tout est fait' : `${pl(n - f, 'restante')}`] }
    }
    case 'prep': {
      const it = elementsDuType(c, 'prep')
      if (!it.length) return { lignes: ['Rien pour l’instant'] }
      const emp = it.filter(x => (x.st ?? 0) === 2).length
      const enCours = it.filter(x => (x.st ?? 0) !== 2).slice(0, 2).map(x => `${x.texte} · ${(x.st ?? 0) === 1 ? 'prêt' : 'à préparer'}`)
      return { grand: String(emp), sur: `/ ${it.length}`, pourcent: pct(emp, it.length), lignes: enCours.length ? enCours : ['Tout est emporté'] }
    }
    case 'courses': {
      const n = c.courses.length, r = c.courses.filter(i => !i.coche).length
      if (!n) return { lignes: ['Liste vide'] }
      const plusTard = c.courses.filter(i => !i.coche && i.activerLe && i.activerLe > aujourdhui).length
      return {
        grand: String(r),
        lignes: [r ? `${pl(r, 'article')} à acheter` : 'Tout est acheté', ...(plusTard ? [`dont ${plusTard} plus tard`] : n - r ? [`${pl(n - r, 'acheté')}`] : [])],
      }
    }
    case 'programme': {
      // Même ordre que l'écran Programme : par jour, puis l'ordre choisi, puis l'heure
      const it = trierProgramme(elementsDuType(c, 'programme')).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
      if (!it.length) return { lignes: ['À construire'] }
      return { etapes: it.slice(0, 3).map(x => ({ heure: x.time ?? '', texte: x.texte })), lignes: it.length > 3 ? [`+${pl(it.length - 3, 'étape')}`] : [] }
    }
    case 'invites': {
      const it = elementsDuType(c, 'invites')
      if (!it.length) return { lignes: ['Aucun invité'] }
      const pers = (l: typeof it) => l.reduce((s, x) => s + (x.nb || 1), 0)
      const ok = pers(it.filter(x => (x.st ?? 0) === 1)), att = it.filter(x => (x.st ?? 0) === 0).length
      const tout = pers(it.filter(x => (x.st ?? 0) !== 2))
      return { grand: String(ok), sur: `/ ${tout}`, lignes: [`confirmés${att ? ` · ${att} en attente` : ''}`] }
    }
    case 'budget': {
      const s = elementsDuType(c, 'budget').reduce((a, x) => a + (x.price || 0), 0)
      if (!e.budget && !s) return { lignes: ['Pas de budget'] }
      return { grand: euros(s), pourcent: e.budget ? Math.min(100, pct(s, e.budget)) : undefined, lignes: [e.budget ? `sur ${euros(e.budget)} prévus` : 'dépensés'] }
    }
    case 'idees': {
      const it = elementsDuType(c, 'idees'), menu = it.filter(estMenu), idees = it.filter(x => !estMenu(x))
      if (!it.length) return { lignes: ['Aucune idée'] }
      const photos = idees.filter(x => x.photoId).slice(0, 3).map(x => x.photoId!)
      return {
        grand: idees.length ? String(idees.length) : undefined, photos: photos.length ? photos : undefined,
        lignes: [...(photos.length ? [] : idees.slice(0, 1).map(x => x.texte)), ...(menu.length ? [`Menu : ${pl(menu.length, 'recette')}`] : [])],
      }
    }
    case 'valises': {
      const it = elementsDuType(c, 'valises'), f = it.filter(x => x.done).length
      return it.length ? { grand: String(f), sur: `/ ${it.length}`, pourcent: pct(f, it.length), lignes: ['affaires prêtes'] } : { lignes: ['Valises vides'] }
    }
  }
}

/** « Jour J », « La veille », « J-3 », ou la date si elle tombe après l'événement. */
export function echeanceRelative(echeance: string, debut: string): string {
  const n = Math.round((new Date(`${debut}T12:00:00`).getTime() - new Date(`${echeance}T12:00:00`).getTime()) / 864e5)
  if (n === 0) return 'Jour J'
  if (n === 1) return 'La veille'
  if (n > 1) return `J-${n}`
  return 'Après l’événement'
}


/** Prochaine action : le préparatif non fait à l'échéance la plus proche (sans échéance en dernier). */
export function prochaineAction(taches: Tache[]): { tache: Tache; echeance?: string } | null {
  const restantes = taches.filter(t => t.statut !== 'fait')
    .map(t => ({ tache: t, echeance: jour(t.dateEcheance) }))
    .sort((a, b) => (a.echeance ?? '9999').localeCompare(b.echeance ?? '9999') || +new Date(a.tache.createdAt) - +new Date(b.tache.createdAt))
  return restantes[0] ?? null
}

/**
 * Range la saisie dans l'espace choisi (activé s'il ne l'était pas) et renvoie
 * de quoi annuler. `nouveau` est faux si l'article était déjà dans les courses.
 */
export async function ajouterDansEvenement(e: Evenement, r: Routage, date: string, occurrence?: string): Promise<{ annuler?: () => Promise<unknown>; nouveau: boolean }> {
  const actifs = modulesDe(e)
  if (!actifs.includes(r.destination)) await evenementService.update(e.id, { modulesActifs: [...actifs, r.destination] })
  switch (r.destination) {
    case 'checklist': { const id = await ajouterTache(e.id, r.texte, undefined, undefined, occurrence); return { nouveau: true, annuler: () => supprimer('taches', id) } }
    case 'courses': {
      const { id, nouveau } = await ajouterAchat(r.texte, { evenementId: e.id })
      return { nouveau, annuler: nouveau ? () => supprimer('coursesItems', id) : undefined }
    }
    case 'programme': {
      const id = await ajouterElement(e.id, 'programme', { texte: r.texte, date, ...(r.heure ? { time: r.heure } : {}) })
      return { nouveau: true, annuler: () => supprimer('elementsEvenement', id) }
    }
    default: {
      const id = await ajouterElement(e.id, r.destination, { texte: r.texte })
      return { nouveau: true, annuler: () => supprimer('elementsEvenement', id) }
    }
  }
}

/** Espaces proposés par « Organiser davantage » pour une fiche simple (aucun n'est activé d'office). */
export function espacesSuggeres(modulesCategorie: ModuleEvenement[]): ModuleEvenement[] {
  return modulesCategorie.length ? modulesCategorie : ['checklist', 'prep', 'programme']
}

