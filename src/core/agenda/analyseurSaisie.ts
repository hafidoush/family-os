/**
 * FAMILY OS — Analyseur de l'ajout rapide (refonte Agenda v2, étape 2)
 *
 * Lit une phrase libre (« Dentiste 14h », « Acheter des bougies », « Appeler
 * l'école demain ») et en déduit le type, la date, l'heure, la catégorie et le
 * thème photo. Fonction pure : rien n'est enregistré, tout reste modifiable
 * d'un toucher dans l'ajout rapide.
 *
 * Les dates sont des chaînes AAAA-MM-JJ, l'heure une chaîne HH:mm.
 */
import type { CategorieEvenement } from '../../shared/types'
import { themePhotoDuTexte } from '../photos/bibliotheque'

export type TypeSaisie = 'evenement' | 'tache' | 'achat' | 'idee'

export interface ContexteSaisie {
  /** Jour sur lequel on ajoute (jour touché, ou aujourd'hui) */
  date: string
  /** Aujourd'hui, pour savoir si « 21 décembre » est cette année ou la suivante */
  aujourdhui: string
  /** Ajout depuis un jour précis : une idée datée devient une tâche */
  depuisJour?: boolean
}

export interface AnalyseSaisie {
  type: TypeSaisie
  /** Texte nettoyé de l'heure et de la date reconnues */
  titre: string
  date: string
  heure?: string
  categorie?: CategorieEvenement
  /** Thème photo de la bibliothèque (« cinema », « sante »…) */
  theme?: string
  /** Ce qui a été compris, en clair (« heure lue, mot-clé « cinéma » ») */
  raisons: string[]
}

// ─── Vocabulaire ─────────────────────────────────────────────────────────────

/** Mot-clé → catégorie (15 catégories depuis l'étape 3) et thème photo. */
const MOTS_CLES: [RegExp, CategorieEvenement, string, string][] = [
  [/\b(dentiste|orthodont\w*)\b/, 'sante', 'sante', 'dentiste'],
  [/\b(medecin|pediatre|docteur|vaccin\w*|orthophon\w*|orthoptiste|kine\w*|pharmacie)\b/, 'sante', 'sante', 'médecin'],
  [/\bcinema\b/, 'sorties', 'cinema', 'cinéma'],
  [/\b(biblio\w*|mediatheque)\b/, 'sorties', 'bibliotheque', 'bibliothèque'],
  [/\b(musee|expo\w*)\b/, 'sorties', 'musee', 'musée'],
  [/\b(parc|foret|nature|pique-?nique|balade|zoo|ferme)\b/, 'sorties', 'nature', 'sortie nature'],
  [/\banniv\w*/, 'anniv', 'anniversaire', 'anniversaire'],
  // « Fête de famille chez Mamie » : la famille l'emporte sur « fête » (scénario C)
  [/\bfete\b.*\b(famille|mamie|papi|cousins?|cousines?|tata|tonton)\b|\b(famille|mamie|papi|cousins?|cousines?)\b.*\bfete\b/, 'famille', 'famille', 'fête de famille'],
  [/\b(mariage|henne|fete|soiree a theme)\b/, 'mariage', 'mariage', 'fête'],
  [/\b(spectacle|kermesse|reunion (des )?parents|ecole|maitresse)\b/, 'ecole', 'spectacle', 'école'],
  // « Préfecture titre de séjour » : une démarche, pas un voyage
  [/\b(prefecture|(titre|carte) de sejour)\b/, 'admin', 'rdv', 'démarche'],
  [/\b(train|gare|tgv)\b/, 'voyage', 'train', 'train'],
  [/\b(voyage|sejour|valise|depart)\b|\b(vacances|week-?end) a\b/, 'voyage', 'voyage', 'voyage'],
  [/\b(ramadan|aid|mosquee|iftar|tarawih)\b/, 'ramadan', 'ramadan', 'ramadan'],
  [/\b(atelier|peinture|bricolage|pate a sel|activite manuelle)\b/, 'enfants', 'creatif', 'activité créative'],
  [/\b(cosy|soiree (film|jeux))\b/, 'maison', 'cosy', 'soirée cosy'],
  [/\b(en couple|a deux|diner a deux|resto a deux)\b/, 'couple', 'couple', 'moment à deux'],
  [/\b(mamie|papi|famille|cousins?|cousines?|tata|tonton|galette)\b/, 'famille', 'famille', 'famille'],
  [/\b(caf|impots|prefecture|mairie|banque|assurance|papiers|notaire)\b/, 'admin', 'rdv', 'démarche'],
  [/\b(travail|bureau|teletravail|client|projet pro)\b/, 'travail', 'rdv', 'travail'],
  [/\b(rdv|rendez-vous)\b/, 'rdv', 'rdv', 'rendez-vous'],
]

/** Thème photo deviné d'un titre (« Anniversaire Amel » → anniversaire), sinon undefined. */
/** Thème photo d'un titre (bibliothèque v2 : une photo par situation, indépendante de la catégorie). */
export function themeDuTitre(titre: string): string | undefined {
  return themePhotoDuTexte(normaliser(titre))
}

const VERBES = /^(appeler|commander|reserver|envoyer|payer|ranger|rendre|verifier|penser a|prendre|faire|nettoyer|rassembler|confirmer|preparer|ecrire|imprimer|telecharger|chercher|laver|trier|repondre|inscrire|relancer|recuperer|deposer|signer|emporter|apporter|offrir|emballer|decorer|planifier|organiser)\b/
const ACHAT = /^(acheter|racheter)\b/
/** « Acheter cadeau Sarah », « Acheter des fleurs pour Maman » : une démarche, pas un article de courses (scénario B). */
export const ACHAT_TACHE = /^(?:re)?acheter\s+(?:(?:un|une|le|la|les|des|son|sa|ses|leur|leurs)\s+)?(?:cadeaux?|presents?|surprises?)\b/
const POUR_PRENOM = /\bpour\s+\p{Lu}/u
const POUR_PROCHE = /\bpour\s+(?:(?:ma|mon|mes|sa|son|ses|la|le|les|leur|leurs)\s+)?(?:m[eè]re|p[eè]re|maman|papa|s(?:œ|oe)ur|fr[eè]re|fille|fils|femme|mari|tante|oncle|cousins?|cousines?|amis?|amies?|copines?|copains?|ma[iî]tresse|ma[iî]tre|grands?-parents|grand-m[eè]re|grand-p[eè]re|enfants?|voisins?|voisines?|belle-m[eè]re|beau-p[eè]re)\b/iu
export const pourQuelquUn = (source: string) => POUR_PRENOM.test(source) || POUR_PROCHE.test(source)
const IDEE = /^(idee\s*:?|et si\b|j'aimerais\b|ce serait bien\b)/
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

// ─── Outils ──────────────────────────────────────────────────────────────────

/** Minuscules, sans accents, apostrophe droite. Même longueur que le texte NFC d'origine. */
export function normaliser(s: string): string {
  return s.normalize('NFC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'")
}

const P = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ajouterJours = (s: string, n: number) => { const d = P(s); d.setDate(d.getDate() + n); return iso(d) }

type Plage = [number, number]

function retirer(texte: string, plages: Plage[]): string {
  let t = texte
  for (const [a, b] of [...plages].sort((x, y) => y[0] - x[0])) t = t.slice(0, a) + ' ' + t.slice(b)
  t = t.replace(/\s+/g, ' ').trim()
  // Mots de liaison restés seuls en fin ou en début de phrase
  for (let i = 0; i < 3; i++) t = t.replace(/[\s,;:–-]+(à|a|le|vers|pour|de|du|ce|cet|cette)$/i, '').replace(/[\s,;:–-]+$/, '').trim()
  return t
}

const majuscule = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// ─── Analyse ─────────────────────────────────────────────────────────────────

export function analyserSaisie(texte: string, ctx: ContexteSaisie): AnalyseSaisie {
  const source = texte.normalize('NFC').trim()
  const n = normaliser(source)
  const r: AnalyseSaisie = { type: 'tache', titre: source, date: ctx.date, raisons: [] }
  if (!n) return r
  const plages: Plage[] = []

  // Heure : « 14h », « 14 h 30 », « 9:15 », « à 9h », « vers 15h »
  const h = /(?:\b(?:a|vers)\s+)?\b([01]?\d|2[0-3])\s*(?:h|:)\s*([0-5]\d)?(?![\w])/.exec(n)
  if (h) {
    r.heure = `${h[1].padStart(2, '0')}:${h[2] ?? '00'}`
    plages.push([h.index, h.index + h[0].length])
    r.raisons.push('heure lue')
  }

  // Date : demain, après-demain, aujourd'hui, un jour de la semaine, « 21 décembre »
  const rel = /\b(apres-demain|demain|aujourd'hui)\b/.exec(n)
  const dm = new RegExp(`(?:\\b(?:le|ce)\\s+)?(?:\\b(?:${JOURS.join('|')})\\s+)?\\b(\\d{1,2})(?:er)?\\s+(${MOIS.join('|')})\\b`).exec(n)
  const js = new RegExp(`(?:\\b(?:ce|le)\\s+)?\\b(${JOURS.join('|')})\\b`).exec(n)
  if (rel) {
    r.date = rel[1] === 'demain' ? ajouterJours(ctx.aujourdhui, 1) : rel[1] === 'apres-demain' ? ajouterJours(ctx.aujourdhui, 2) : ctx.aujourdhui
    plages.push([rel.index, rel.index + rel[0].length])
    r.raisons.push(`« ${rel[1].replace('apres', 'après').replace("aujourd'hui", 'aujourd’hui')} »`)
  } else if (dm) {
    const jour = Number(dm[1]), mois = MOIS.indexOf(dm[2])
    const aujourd = P(ctx.aujourdhui)
    let d = new Date(aujourd.getFullYear(), mois, jour)
    if (d.getMonth() === mois && iso(d) < ctx.aujourdhui) d = new Date(aujourd.getFullYear() + 1, mois, jour)
    if (d.getMonth() === mois) {
      r.date = iso(d)
      plages.push([dm.index, dm.index + dm[0].length])
      r.raisons.push('date lue')
    }
  } else if (js && !/\btous les\b/.test(n)) {
    const cible = JOURS.indexOf(js[1])
    let k = ajouterJours(ctx.date, 1)
    while (P(k).getDay() !== cible) k = ajouterJours(k, 1)
    r.date = k
    plages.push([js.index, js.index + js[0].length])
    r.raisons.push(`« ${js[1]} »`)
  }

  const kw = MOTS_CLES.find(([re]) => re.test(n))
  if (kw) r.categorie = kw[1]
  // Démarches, santé, travail : jamais de photo, l'icône suffit
  const themePhoto = kw && ['admin', 'sante', 'travail'].includes(kw[1]) ? undefined : themePhotoDuTexte(n)
  if (themePhoto) r.theme = themePhoto

  // Idée (« Idée : … », « Et si… ») : sans date, sauf depuis un jour où elle devient une tâche
  const idee = IDEE.exec(n)
  if (idee) {
    const sans = retirer(source.slice(idee[0].length), plages.map(([a, b]) => [a - idee[0].length, b - idee[0].length] as Plage).filter(([a]) => a >= 0))
    r.titre = majuscule(idee[0].startsWith('idee') ? sans : retirer(source, plages)) || majuscule(source)
    if (ctx.depuisJour) { r.type = 'tache'; r.raisons = ['une idée datée devient une tâche']; return r }
    r.type = 'idee'; r.raisons = ['commence par « idée »']; r.date = ctx.date
    return r
  }

  // Achat : « acheter … » → liste de courses
  const achat = ACHAT.exec(n)
  if (achat && (ACHAT_TACHE.test(n) || pourQuelquUn(source))) {
    r.titre = majuscule(retirer(source, plages)) || majuscule(source)
    r.type = 'tache'
    r.raisons.unshift('un achat pour quelqu’un → tâche')
    delete r.categorie; delete r.theme
    return r
  }
  if (achat) {
    r.type = 'achat'
    const reste = retirer(source.slice(achat[0].length), plages.map(([a, b]) => [a - achat[0].length, b - achat[0].length] as Plage).filter(([a]) => a >= 0))
    r.titre = majuscule(reste.replace(/^(du|de la|de l'|de l’|des|un|une|le|la|les|l'|l’)\s*/i, '').trim()) || majuscule(source)
    r.raisons.unshift('« acheter » → courses')
    delete r.categorie; delete r.theme
    return r
  }

  r.titre = majuscule(retirer(source, plages)) || majuscule(source)

  // Verbe d'action : une tâche (« Appeler l'école », « Commander le gâteau »)
  const verbe = VERBES.exec(n)
  if (verbe) {
    r.type = 'tache'
    r.raisons.unshift(`verbe « ${source.split(/\s+/)[0].toLowerCase()} »`)
    delete r.categorie; delete r.theme
    return r
  }

  // Mot-clé ou heure : un événement
  if (kw || r.heure) {
    r.type = 'evenement'
    if (!kw) r.categorie = 'rdv'
    r.raisons.unshift(kw ? `mot-clé « ${kw[3]} »` : 'horaire sans verbe d’action')
    return r
  }

  r.type = 'tache'
  r.raisons.push('tâche par défaut')
  return r
}
