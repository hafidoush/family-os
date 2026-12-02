/**
 * Données de démonstration de l'Agenda — app de test hors ligne UNIQUEMENT
 * (npm run dev:hors-ligne). Jamais chargé dans la version en ligne.
 * Mêmes événements que la démonstration du prototype, pour comparer les captures.
 */
import { db } from '../core/db/database'
import { withUpdate } from '../core/db/helpers'
import {
  ajouterCourse, ajouterElement, ajouterTache, creerEvenement,
} from '../core/evenements/ficheEvenement'
import { TacheService } from '../modules/maison/services/TacheService'
import { evenementService } from '../modules/famille/services/evenementService'

async function demo() {
  await (await import('../core/agenda/calendrierScolaireAgenda')).assurerCalendrierScolaire()
  await (await import('../core/maSemaine/modeles')).assurerModelesJournee()
  ;(await import('../core/agenda/suiviCalendrier')).suivreCalendrierScolaire()
  // Repart de zéro pour les événements de démonstration (préfixe « Démo » dans les notes)
  const anciens = await db.evenements.filter(e => (e.notes ?? '') === 'demo').toArray()
  for (const e of anciens) {
    // (base de test uniquement) tout ce qui appartient aux anciennes démonstrations
    await db.taches.where('id').anyOf((await db.taches.filter(t => t.evenementAssocie === e.id).toArray()).map(t => t.id)).delete()
    await db.coursesItems.where('evenementId').equals(e.id).delete()
    await db.elementsEvenement.where('evenementId').equals(e.id).delete()
    await db.evenements.delete(e.id)
  }
  // tâches orphelines laissées par une démonstration précédente
  const ids = new Set((await db.evenements.toArray()).map(e => e.id))
  const orphelines = await db.taches.filter(t => !!t.evenementAssocie && !ids.has(t.evenementAssocie)).toArray()
  await db.taches.bulkDelete(orphelines.map(t => t.id))

  const ev = async (d: Parameters<typeof creerEvenement>[0], extra: Record<string, unknown> = {}) => {
    const id = await creerEvenement(d)
    await db.evenements.update(id, withUpdate({ notes: 'demo', ...extra }))
    return id
  }
  // Les anniversaires d'Amel et de Rania existent déjà dans la base de test (récurrents)
  const lille = await ev({ titre: 'Week-end à Lille', categorie: 'voyage', debut: '2026-12-28', fin: '2027-01-01', lieu: 'Lille' })
  const t2 = await ajouterTache(lille, 'Réserver le parking', '2026-12-15'); await TacheService.completerTache(t2)
  await ajouterTache(lille, 'Faire le plein', '2026-12-27')
  await ajouterElement(lille, 'valises', { texte: 'Pyjama', who: 'Nawfel', done: true })
  await ajouterElement(lille, 'valises', { texte: 'Doudou', who: 'Manel' })
  await ajouterElement(lille, 'valises', { texte: 'Chargeur', who: 'Moi' })
  await ajouterElement(lille, 'prep', { texte: 'Sac de goûters', date: '2026-12-27' })
  await ajouterElement(lille, 'prep', { texte: 'Trousse à pharmacie', st: 1 })
  await ajouterElement(lille, 'programme', { texte: 'Départ', date: '2026-12-28', time: '09:00', note: 'Prévoir 3 h de route' })
  await ajouterElement(lille, 'budget', { texte: 'Hôtel', price: 320, done: true })
  await ajouterElement(lille, 'budget', { texte: 'Restaurants', price: 150 })

  const j = await ev({ titre: 'Anniversaire des jumeaux', categorie: 'anniv', debut: '2027-01-24', lieu: 'À la maison', heure: '14:00' })
  await ajouterTache(j, 'Commander le gâteau', '2027-01-10')
  await ajouterTache(j, 'Envoyer les invitations', '2026-12-20')
  await ajouterElement(j, 'invites', { texte: 'Famille Ouali', nb: 4, st: 1 })
  await ajouterElement(j, 'invites', { texte: 'Tata Samia', nb: 2, st: 0 })
  await ajouterCourse(j, 'Bougies')
  await ajouterCourse(j, 'Ballons 20')
  await ajouterElement(j, 'idees', { texte: 'Arche de ballons verts', note: 'Coin photo' })

  const r = await ev({ titre: 'Ramadan', categorie: 'ramadan', debut: '2027-02-08', fin: '2027-03-09' })
  await evenementService.update(r, { discret: true })
  return 'démo prête'
}

;(window as unknown as { __demoAgenda: typeof demo }).__demoAgenda = demo
