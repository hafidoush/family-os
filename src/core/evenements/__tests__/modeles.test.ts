import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/database'
import { evenementService } from '../../../modules/famille/services/evenementService'
import { ajouterElement, ajouterTache, contenuEvenement } from '../ficheEvenement'
import { copierEvenement, listerModeles } from '../modeles'

// Refonte Agenda v2, étape 7 : modèles et duplication. Base simulée en mémoire, jamais la vraie.

async function anniversaire() {
  const id = await evenementService.create({
    titre: 'Anniversaire des jumeaux', type: 'evenement', categorie: 'anniv', dateDebut: '2027-01-24T15:00', heureDebut: '15:00',
    journeeEntiere: false, recurrence: false, personnesAssociees: [], contexteMedical: false, modulesActifs: ['checklist', 'prep', 'programme'],
  })
  const t1 = await ajouterTache(id, 'Envoyer les invitations', '2027-01-10')
  await ajouterTache(id, 'Commander le gâteau', '2027-01-21', 3)
  await db.taches.update(t1, { statut: 'fait' })
  await ajouterElement(id, 'prep', { texte: 'Les cadeaux', st: 2 })
  await ajouterElement(id, 'programme', { texte: 'Accueil', time: '15:00', date: '2027-01-24' })
  return (await db.evenements.get(id))!
}

beforeEach(async () => {
  await db.open()
  await Promise.all([db.evenements.clear(), db.taches.clear(), db.elementsEvenement.clear()])
})

describe('Dupliquer', () => {
  it('nouvel événement, tâches non cochées, dates décalées, éléments remis à zéro', async () => {
    const src = await anniversaire()
    const id = await copierEvenement(src, { debut: '2028-01-22' })
    const e = (await db.evenements.get(id))!
    expect(e).toMatchObject({ titre: 'Anniversaire des jumeaux', heureDebut: '15:00', archive: false })
    const c = await contenuEvenement(id)
    const par = (titre: string) => c.taches.find(t => t.titre === titre)!
    expect(c.taches.map(t => t.statut)).toEqual(['a_faire', 'a_faire'])
    expect(new Date(par('Commander le gâteau').dateEcheance!).getDate()).toBe(19) // J-3 depuis le 22
    expect(new Date(par('Envoyer les invitations').dateEcheance!).getDate()).toBe(8) // 14 jours plus tôt, comme la source
    expect(c.elements.find(x => x.type === 'prep')!.st).toBe(0)
    expect(c.elements.find(x => x.type === 'programme')!.date).toBe('2028-01-22')
    // La source ne change pas
    expect((await contenuEvenement(src.id)).taches.find(t => t.titre === 'Envoyer les invitations')!.statut).toBe('fait')
  })
})

describe('Modèles', () => {
  it('un modèle est rangé : invisible ailleurs, ses préparatifs aussi', async () => {
    const src = await anniversaire()
    const m = await copierEvenement(src, { modele: true, titre: 'Anniversaire enfant' })
    const e = (await db.evenements.get(m))!
    expect(e).toMatchObject({ estModele: true, archive: true, titre: 'Anniversaire enfant' })
    expect((await contenuEvenement(m)).taches).toHaveLength(0) // filtré comme archivé
    expect((await listerModeles()).map(x => x.id)).toEqual([m])
  })
  it('créer depuis un modèle : échéances en J-n recalculées, lien vers le modèle', async () => {
    const src = await anniversaire()
    const m = (await db.evenements.get(await copierEvenement(src, { modele: true })))!
    const id = await copierEvenement(m, { debut: '2027-06-12' })
    const e = (await db.evenements.get(id))!
    expect(e).toMatchObject({ modeleSource: m.id, archive: false })
    expect(e.estModele).toBeUndefined()
    const c = await contenuEvenement(id)
    const inv = c.taches.find(t => t.titre === 'Envoyer les invitations')!
    expect(c.taches.map(t => t.echeanceRelative).sort()).toEqual([14, 3])
    expect(new Date(inv.dateEcheance!).getDate()).toBe(29) // 14 jours avant le 12 juin
  })
})
