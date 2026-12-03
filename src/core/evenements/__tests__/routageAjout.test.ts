import { describe, expect, it } from 'vitest'
import { router } from '../routageAjout'

describe('Ajout intelligent dans un événement', () => {
  it('« Acheter des bougies » → À acheter, sans le verbe ni l’article', () => {
    expect(router('Acheter des bougies')).toEqual({ destination: 'courses', texte: 'Bougies' })
  })
  it('« Acheter cadeau Sarah » → Préparatifs (une démarche, pas un article)', () => {
    expect(router('Acheter cadeau Sarah')).toEqual({ destination: 'checklist', texte: 'Acheter cadeau Sarah' })
  })
  it('« Ballons dorés » → À acheter', () => {
    expect(router('Ballons dorés')).toMatchObject({ destination: 'courses', texte: 'Ballons dorés' })
  })
  it('« 17h30 : piñata » → Programme à 17:30', () => {
    expect(router('17h30 : piñata')).toEqual({ destination: 'programme', heure: '17:30', texte: 'Piñata' })
  })
  it('« 15h accueil » → Programme à 15:00', () => {
    expect(router('15h accueil')).toEqual({ destination: 'programme', heure: '15:00', texte: 'Accueil' })
  })
  it('« Idée : nappe dorée » → Idées', () => {
    expect(router('Idée : nappe dorée')).toEqual({ destination: 'idees', texte: 'Nappe dorée' })
  })
  it('« Inviter les cousins » → Invités', () => {
    expect(router('Inviter les cousins')).toEqual({ destination: 'invites', texte: 'Les cousins' })
  })
  it('« Emporter les cadeaux » et « Préparer le gâteau » → À préparer & emporter', () => {
    expect(router('Emporter les cadeaux')).toMatchObject({ destination: 'prep' })
    expect(router('Préparer le gâteau')).toMatchObject({ destination: 'prep' })
  })
  it('« Envoyer les invitations » → Préparatifs', () => {
    expect(router('Envoyer les invitations')).toEqual({ destination: 'checklist', texte: 'Envoyer les invitations' })
  })
  it('« Préparer la liste des invités » reste un préparatif (pas un objet à emporter)', () => {
    expect(router('Préparer la liste des invités')).toMatchObject({ destination: 'checklist' })
  })
  it('champ vide', () => {
    expect(router('   ')).toBeNull()
  })
})
