/**
 * Ajout intelligent dans un événement (refonte Agenda v2, étape 5) : une phrase
 * libre et l'espace où elle ira. Fonction pure ; la destination reste
 * modifiable d'un toucher avant l'ajout.
 *
 *   « Acheter des bougies »          → À acheter (courses de l'événement)
 *   « 17h30 : piñata »               → Programme (17:30)
 *   « Idée : nappe dorée »           → Idées & déco
 *   « Inviter les cousins »          → Invités
 *   « Emporter les cadeaux »         → À préparer & emporter
 *   « Envoyer les invitations »      → Préparatifs (vraie tâche d'À faire)
 */
import type { ModuleEvenement } from '../../shared/types'
import { ACHAT_TACHE, normaliser, pourQuelquUn } from '../agenda/analyseurSaisie'

export type Destination = Extract<ModuleEvenement, 'checklist' | 'courses' | 'programme' | 'idees' | 'invites' | 'prep'>

export interface Routage {
  destination: Destination
  /** Texte à enregistrer (sans « acheter », « idée : », l'heure…) */
  texte: string
  /** Programme : heure lue, HH:mm */
  heure?: string
}

export const DESTINATIONS: Destination[] = ['checklist', 'prep', 'courses', 'programme', 'invites', 'idees']

const majuscule = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const ARTICLE = /^(du|de la|de l'|des|un|une|le|la|les|l')\s*/i

export function router(saisie: string): Routage | null {
  const source = saisie.normalize('NFC').trim()
  const n = normaliser(source)
  if (!n) return null
  // normaliser garde la longueur : les positions lues dans n valent pour source
  const reste = (lg: number) => source.slice(lg).replace(/^[\s:–-]+/, '').trim()

  const idee = /^(idee\s*:?|et si\b)/.exec(n)
  if (idee) return { destination: 'idees', texte: majuscule(idee[0].startsWith('idee') ? reste(idee[0].length) : source) || source }

  const h = /^([01]?\d|2[0-3])\s*(?:h|:)\s*([0-5]\d)?(?![\w])/.exec(n)
  if (h) return { destination: 'programme', heure: `${h[1].padStart(2, '0')}:${h[2] ?? '00'}`, texte: majuscule(reste(h[0].length)) || source }

  // « Acheter cadeau Sarah » : une démarche (préparatif), pas un article de courses
  if (ACHAT_TACHE.test(n) || (/^(re)?acheter\b/.test(n) && pourQuelquUn(source))) return { destination: 'checklist', texte: majuscule(source) }
  const achat = /^(acheter|racheter|prendre)\b/.exec(n)
  if (achat && achat[1] !== 'prendre') return { destination: 'courses', texte: majuscule(reste(achat[0].length).replace(ARTICLE, '')) || source }
  if (/^(bougies?|ballons?|assiettes|gobelets|serviettes|nappe|confettis)\b/.test(n)) return { destination: 'courses', texte: majuscule(source) }

  const inviter = /^inviter\b/.exec(n)
  if (inviter) return { destination: 'invites', texte: majuscule(reste(inviter[0].length)) || source }

  if (/^(emporter|apporter|preparer (le|un|les|des|la|une) (gateau|affaires|sacs?|cadeaux?|valises?|tenues?)|prendre (le|les|la|des) )/.test(n)) {
    return { destination: 'prep', texte: majuscule(source) }
  }
  return { destination: 'checklist', texte: majuscule(source) }
}
