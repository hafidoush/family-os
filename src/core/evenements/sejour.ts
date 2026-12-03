/**
 * Événements parents (refonte Agenda v2, étape 8) : un séjour et les
 * événements qui s'y déroulent, reliés par `parentId` (aucune copie).
 * L'association est seulement proposée : rien n'est relié d'office.
 */
import type { ElementEvenement, Evenement } from '../../shared/types'
import { ajouterJours, jourISO, occurrences } from '../agenda/agendaItems'
import { normaliser } from '../agenda/analyseurSaisie'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i
const debutDe = (e: Pick<Evenement, 'dateDebut'>) => jourISO(new Date(e.dateDebut))
const finDe = (e: Pick<Evenement, 'dateDebut' | 'dateFin'>) => (e.dateFin ? jourISO(new Date(e.dateFin)) : debutDe(e))
const vivant = (e: Evenement) => !e.deletedAt && !e.archive && !e.estModele

/** Un séjour : plusieurs jours, créé par la famille, ni répété, ni discret (Ramadan), ni modèle. */
export function estPeriode(e: Evenement): boolean {
  return vivant(e) && UUID.test(e.id) && !e.recurrence && !e.regleRecurrence && !e.discret && finDe(e) > debutDe(e)
}

/** Événements qui commencent pendant le séjour et ne sont reliés à rien : proposés, jamais reliés d'office. */
export function candidats(parent: Evenement, tous: Evenement[]): Evenement[] {
  const d = debutDe(parent), f = finDe(parent)
  return tous.filter(e => vivant(e) && e.id !== parent.id && UUID.test(e.id) && !e.parentId && !e.discret && !e.recurrence && !e.regleRecurrence
    && debutDe(e) >= d && debutDe(e) <= f && !estPeriodeQuiContient(e, parent))
    .sort((a, b) => debutDe(a).localeCompare(debutDe(b)) || (a.heureDebut ?? '').localeCompare(b.heureDebut ?? ''))
}
// Un autre séjour plus long qui contient celui-ci n'est pas proposé comme enfant
const estPeriodeQuiContient = (e: Evenement, p: Evenement) => debutDe(e) <= debutDe(p) && finDe(e) >= finDe(p)

export interface MomentSejour { heure?: string; titre: string; evenementId?: string; programme?: boolean }

/** Jour par jour : événements reliés et étapes du programme du séjour. */
export function chronologie(parent: Evenement, enfants: Evenement[], programme: ElementEvenement[]): { jour: string; moments: MomentSejour[] }[] {
  const d = debutDe(parent), f = finDe(parent), jours: { jour: string; moments: MomentSejour[] }[] = []
  for (let k = d; k <= f; k = ajouterJours(k, 1)) {
    const m: MomentSejour[] = [
      ...enfants.filter(e => occurrences(e, k, k).length || (debutDe(e) <= k && finDe(e) >= k))
        .map(e => ({ heure: e.journeeEntiere ? undefined : e.heureDebut, titre: e.titre, evenementId: e.id })),
      ...programme.filter(x => x.date === k).map(x => ({ heure: x.time, titre: x.texte, programme: true })),
    ]
    jours.push({ jour: k, moments: m.sort((a, b) => (a.heure ?? '00:00').localeCompare(b.heure ?? '00:00')) })
  }
  return jours
}

// ─── Valises : compléments selon la saison, la durée, le trajet et ce qui est prévu ───

export interface Suggestion { texte: string; raison: string }

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** Règles locales et visibles : chaque suggestion dit pourquoi elle est là. */
export function suggestionsValise(parent: Pick<Evenement, 'titre' | 'lieu' | 'theme' | 'dateDebut' | 'dateFin'>, enfants: Pick<Evenement, 'titre' | 'categorie' | 'theme'>[], deja: string[]): Suggestion[] {
  const r: Suggestion[] = []
  const d = debutDe(parent), f = finDe(parent)
  const nuits = Math.round((new Date(`${f}T12:00`).getTime() - new Date(`${d}T12:00`).getTime()) / 864e5)
  const mois = new Date(`${d}T12:00`).getMonth(), saison = MOIS[mois]
  if ([11, 0, 1].includes(mois)) r.push({ texte: 'Manteau, bonnet, gants', raison: saison }, { texte: 'Écharpe', raison: saison })
  else if ([5, 6, 7].includes(mois)) r.push({ texte: 'Maillot de bain', raison: saison }, { texte: 'Crème solaire', raison: saison }, { texte: 'Casquette', raison: saison }, { texte: 'Gourde', raison: saison })
  else r.push({ texte: 'Coupe-vent', raison: saison }, { texte: 'Parapluie', raison: saison })
  if (nuits >= 1) r.push({ texte: `Tenues pour ${nuits + 1} jours`, raison: `${nuits} nuit${nuits > 1 ? 's' : ''}` })
  if (nuits >= 4) r.push({ texte: 'Sac à linge sale', raison: `${nuits} nuits` })

  const trajet = normaliser(`${parent.titre} ${parent.lieu ?? ''} ${parent.theme ?? ''}`)
  if (/\b(train|tgv|ouigo|gare)\b/.test(trajet)) r.push({ texte: 'Billets de train', raison: 'en train' }, { texte: 'Jeux calmes pour le trajet', raison: 'en train' })
  if (/\b(avion|vol|aeroport)\b/.test(trajet)) r.push({ texte: 'Pièces d’identité', raison: 'en avion' }, { texte: 'Liquides en petit format', raison: 'en avion' })
  if (/\b(voiture|route)\b/.test(trajet)) r.push({ texte: 'Jeux pour la voiture', raison: 'en voiture' })

  for (const e of enfants) {
    // Seulement les mots du titre : le thème photo par défaut d'une catégorie ne dit rien de l'activité
    const t = normaliser(e.titre)
    if (e.categorie === 'mariage' || /\b(mariage|soiree|fete)\b/.test(t)) r.push({ texte: 'Tenue de fête', raison: e.titre }, { texte: 'Cadeau', raison: e.titre })
    if (/\b(piscine|plage|mer|baignade)\b/.test(t)) r.push({ texte: 'Maillot de bain', raison: e.titre }, { texte: 'Serviette de bain', raison: e.titre })
    if (/\b(randonnee|balade|foret|nature)\b/.test(t)) r.push({ texte: 'Chaussures de marche', raison: e.titre })
    if (e.categorie === 'anniv' || /\banniversaire\b/.test(t)) r.push({ texte: 'Cadeau', raison: e.titre })
  }
  const present = new Set(deja.map(x => normaliser(x)))
  const vus = new Set<string>()
  return r.filter(s => { const k = normaliser(s.texte); if (vus.has(k) || present.has(k)) return false; vus.add(k); return true })
}
