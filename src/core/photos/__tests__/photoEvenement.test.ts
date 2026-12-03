import { describe, expect, it } from 'vitest'
import { SANS_PHOTO, photoAffichee } from '../photoEvenement'

const e = (p: Record<string, unknown>) => ({ id: 'abc-123', titre: 'X', type: 'evenement', ...p }) as never

describe('Photo affichée (rien n’est écrit)', () => {
  it('garde la photo choisie, même une ancienne de la v1', () => {
    expect(photoAffichee(e({ photoId: 'bib:musee_03' }))).toBe('bib:musee_03')
    expect(photoAffichee(e({ photoId: 'perso-1' }))).toBe('perso-1')
  })
  it('« Sans couverture » reste sans photo', () => {
    expect(photoAffichee(e({ photoId: SANS_PHOTO }))).toBeUndefined()
  })
  it('ancien événement : la situation devinée du titre, toujours la même', () => {
    expect(photoAffichee(e({ titre: 'Anniversaire Amel 🎂', type: 'anniversaire' }))).toBe('bib:gateau-anniversaire_01')
    expect(photoAffichee(e({ titre: 'Sortie au cinéma', categorie: 'famille' }))).toBe('bib:cinema_04')
    expect(photoAffichee(e({ titre: 'Marché de Noël de l’école', categorie: 'ecole' }))).toBe('bib:marche-de-noel_01')
    expect(photoAffichee(e({ titre: 'Marché de Noël samedi', categorie: 'sorties' }))).toBe('bib:marche-de-noel_01')
  })
  it('sans mot reconnu : la photo de la catégorie, puis l’ancien thème enregistré', () => {
    expect(photoAffichee(e({ titre: 'Réunion', categorie: 'famille' }))).toBe('bib:repas-familial_01')
    expect(photoAffichee(e({ titre: 'Atelier du mercredi', theme: 'creatif', categorie: 'enfants' }))).toBe('bib:peinture_01')
  })
  it('Administratif, Santé, Travail : l’icône, même avec un mot reconnu', () => {
    expect(photoAffichee(e({ titre: 'Préfecture titre de séjour', categorie: 'admin' }))).toBeUndefined()
    expect(photoAffichee(e({ titre: 'Dentiste', categorie: 'sante', theme: 'sante' }))).toBeUndefined()
    expect(photoAffichee(e({ titre: 'Réunion projet', categorie: 'travail' }))).toBeUndefined()
  })
  it('Rendez-vous : l’icône, sauf si le titre dit une situation (« Coiffeur »)', () => {
    expect(photoAffichee(e({ titre: 'Banque 10h', categorie: 'rdv', theme: 'rdv' }))).toBeUndefined()
    expect(photoAffichee(e({ titre: 'Coiffeur', categorie: 'rdv' }))).toBe('bib:coiffure_01')
  })
  it('vacances, fériés et événements discrets : pas de photo', () => {
    expect(photoAffichee(e({ id: 'vacances-2026-noel' }))).toBeUndefined()
    expect(photoAffichee(e({ discret: true }))).toBeUndefined()
  })
})
