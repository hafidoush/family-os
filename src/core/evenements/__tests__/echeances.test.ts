import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { dateRelative, libelleRelatif } from '../echeances'
import { ajouterTache } from '../ficheEvenement'
import { evenementService } from '../../../modules/famille/services/evenementService'

// Base simulée en mémoire, jamais la vraie.
beforeEach(async () => { await db.open(); await Promise.all([db.evenements.clear(), db.taches.clear()]) })

const jour = (d?: Date) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : undefined)

describe('Échéances relatives', () => {
  it('calcul et libellés', () => {
    expect(dateRelative('2027-01-24', 7)).toBe('2027-01-17')
    expect(dateRelative('2027-03-01', 1)).toBe('2027-02-28')
    expect([0, 1, 7].map(libelleRelatif)).toEqual(['Jour J', 'La veille', 'J-7'])
  })

  it('un préparatif J-7 suit l’événement ; une date à la main et une tâche faite ne bougent pas', async () => {
    const id = await evenementService.create({ titre: 'Anniversaire', type: 'anniversaire', dateDebut: '2027-01-24T14:00', journeeEntiere: false, recurrence: false, personnesAssociees: [], contexteMedical: false })
    const rel = await ajouterTache(id, 'Envoyer les invitations', '2027-01-17', 7)
    const fixe = await ajouterTache(id, 'Réserver la salle', '2027-01-02')
    const faite = await ajouterTache(id, 'Choisir le thème', '2027-01-21', 3)
    await db.taches.update(faite, { statut: 'fait' })

    await evenementService.update(id, { dateDebut: '2027-01-31T14:00' })

    expect(jour((await db.taches.get(rel))!.dateEcheance)).toBe('2027-01-24')
    expect(jour((await db.taches.get(fixe))!.dateEcheance)).toBe('2027-01-02')
    expect(jour((await db.taches.get(faite))!.dateEcheance)).toBe('2027-01-21')
  })

  it('changer autre chose que la date ne touche pas les tâches', async () => {
    const id = await evenementService.create({ titre: 'Fête', type: 'evenement', dateDebut: '2027-02-10T00:00', journeeEntiere: true, recurrence: false, personnesAssociees: [], contexteMedical: false })
    const t = await ajouterTache(id, 'Gâteau', '2027-02-09', 1)
    const avant = (await db.taches.get(t))!.updatedAt
    await evenementService.update(id, { titre: 'Grande fête' })
    expect((await db.taches.get(t))!.updatedAt).toEqual(avant)
  })
})
