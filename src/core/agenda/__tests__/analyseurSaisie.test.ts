import { describe, expect, it } from 'vitest'
import { analyserSaisie } from '../analyseurSaisie'

// Jeudi 3 décembre 2026, ajout depuis aujourd'hui
const CTX = { date: '2026-12-03', aujourdhui: '2026-12-03' }
const JOUR = { ...CTX, depuisJour: true }
const a = (t: string, c = CTX) => analyserSaisie(t, c)

describe('Analyseur de l’ajout rapide : type', () => {
  it('« Dentiste 14h » : événement santé, heure lue, titre nettoyé, pas de photo (l’icône suffit)', () => {
    expect(a('Dentiste 14h')).toMatchObject({ type: 'evenement', titre: 'Dentiste', heure: '14:00', categorie: 'sante', date: '2026-12-03' })
    expect(a('Dentiste 14h').theme).toBeUndefined()
  })
  it('« Cinéma avec les enfants à 15h » : événement, Sorties & loisirs, thème cinéma', () => {
    expect(a('Cinéma avec les enfants à 15h')).toMatchObject({ type: 'evenement', titre: 'Cinéma avec les enfants', heure: '15:00', categorie: 'sorties', theme: 'cinema' })
  })
  it('« Fête de famille chez Mamie 16h » (scénario C) : Famille, pas Mariage & fête', () => {
    expect(a('Fête de famille chez Mamie 16h')).toMatchObject({ type: 'evenement', categorie: 'famille', heure: '16:00' })
    expect(a('Fête de fin d’année')).toMatchObject({ categorie: 'mariage' })
  })
  it('« Appeler le médecin à 9h » : tâche (le verbe l’emporte), heure gardée', () => {
    expect(a('Appeler le médecin à 9h')).toMatchObject({ type: 'tache', titre: 'Appeler le médecin', heure: '09:00' })
  })
  it('« Commander le gâteau » : tâche', () => {
    expect(a('Commander le gâteau')).toMatchObject({ type: 'tache', titre: 'Commander le gâteau' })
  })
  it('« Acheter du lait » : achat, titre sans le verbe ni l’article', () => {
    expect(a('Acheter du lait')).toMatchObject({ type: 'achat', titre: 'Lait' })
  })
  it('« Acheter cadeau Sarah » (scénario B) : tâche, titre gardé, date du jour choisi', () => {
    expect(a('Acheter cadeau Sarah', { ...JOUR, date: '2026-12-10' })).toMatchObject({ type: 'tache', titre: 'Acheter cadeau Sarah', date: '2026-12-10' })
    expect(a('Acheter des fleurs pour Maman')).toMatchObject({ type: 'tache' })
    expect(a('Acheter un cadeau pour ma sœur')).toMatchObject({ type: 'tache' })
    expect(a('Acheter des pommes pour la tarte')).toMatchObject({ type: 'achat', titre: 'Pommes pour la tarte' })
  })
  it('« Acheter des bougies demain » : achat daté', () => {
    expect(a('Acheter des bougies demain')).toMatchObject({ type: 'achat', titre: 'Bougies', date: '2026-12-04' })
  })
  it('« Idée : décoration avec des ballons » : idée, depuis le bouton +', () => {
    expect(a('Idée : décoration avec des ballons')).toMatchObject({ type: 'idee', titre: 'Décoration avec des ballons' })
  })
  it('… mais depuis un jour, une idée datée devient une tâche', () => {
    expect(a('Idée : décoration avec des ballons', JOUR)).toMatchObject({ type: 'tache', titre: 'Décoration avec des ballons' })
  })
  it('sans indice : tâche par défaut', () => {
    expect(a('Piscine')).toMatchObject({ type: 'tache', titre: 'Piscine' })
  })
  it('une heure seule suffit à faire un événement', () => {
    expect(a('Réunion 18h30')).toMatchObject({ type: 'evenement', heure: '18:30', categorie: 'rdv', titre: 'Réunion' })
  })
  it('« Visite chez mamie » : événement famille', () => {
    expect(a('Visite chez mamie')).toMatchObject({ type: 'evenement', categorie: 'famille', theme: 'visite-familiale' })
  })
  it('« Iftar chez tata » : Ramadan avant famille', () => {
    expect(a('Iftar chez tata samedi')).toMatchObject({ type: 'evenement', categorie: 'ramadan', date: '2026-12-05' })
  })
})

describe('Analyseur : nouvelles catégories (étape 3)', () => {
  it('atelier → Enfants, photo Peinture', () => {
    expect(a('Atelier peinture samedi')).toMatchObject({ categorie: 'enfants', theme: 'peinture' })
  })
  it('préfecture → Administratif', () => {
    expect(a('Préfecture 9h30')).toMatchObject({ type: 'evenement', categorie: 'admin', heure: '09:30' })
    expect(a('Préfecture titre de séjour lundi')).toMatchObject({ categorie: 'admin' })
    expect(a('Préfecture titre de séjour lundi').theme).toBeUndefined()
  })
  it('dîner à deux → Couple', () => {
    expect(a('Dîner à deux vendredi')).toMatchObject({ type: 'evenement', categorie: 'couple', theme: 'diner-amoureux' })
  })
  it('Iftar reste dans Spiritualité (identifiant ramadan inchangé)', () => {
    expect(a('Iftar chez tata')).toMatchObject({ categorie: 'ramadan' })
  })
})

describe('Analyseur : dates', () => {
  it('demain et après-demain partent d’aujourd’hui', () => {
    expect(a('Dentiste demain 10h').date).toBe('2026-12-04')
    expect(a('Dentiste après-demain').date).toBe('2026-12-05')
  })
  it('un jour de la semaine : le prochain après le jour touché', () => {
    expect(a('Bibliothèque samedi').date).toBe('2026-12-05')
    expect(a('Bibliothèque jeudi').date).toBe('2026-12-10') // pas aujourd'hui
    expect(a('Bibliothèque samedi', { ...JOUR, date: '2026-12-12' }).date).toBe('2026-12-19')
  })
  it('« le 21 décembre » : cette année ; « 5 janvier » : l’année suivante', () => {
    expect(a('Musée avec les enfants le 21 décembre à 14h')).toMatchObject({ date: '2026-12-21', heure: '14:00', titre: 'Musée avec les enfants', theme: 'musee' })
    expect(a('Galette des rois 5 janvier').date).toBe('2027-01-05')
  })
  it('« le mercredi 9 décembre » : le jour de la semaine disparaît aussi du titre', () => {
    expect(a('Atelier peinture le mercredi 9 décembre')).toMatchObject({ date: '2026-12-09', titre: 'Atelier peinture' })
  })
  it('« 2 décembre » déjà passé → l’année suivante', () => {
    expect(a('Spectacle 2 décembre').date).toBe('2027-12-02')
  })
  it('« tous les samedis » ne fixe pas de date', () => {
    expect(a('Piscine tous les samedis').date).toBe('2026-12-03')
  })
  it('sans date dans la phrase : le jour touché', () => {
    expect(a('Dentiste 14h', { ...JOUR, date: '2026-12-09' }).date).toBe('2026-12-09')
  })
})

describe('Analyseur : robustesse', () => {
  it('champ vide', () => {
    expect(a('   ')).toMatchObject({ type: 'tache', titre: '' })
  })
  it('apostrophes typographiques et majuscules', () => {
    expect(a('APPELER l’école')).toMatchObject({ type: 'tache' })
  })
  it('une quantité n’est pas une heure', () => {
    expect(a('Acheter lait 2 L').heure).toBeUndefined()
  })
  it('explique ce qui a été compris', () => {
    expect(a('Cinéma demain 15h').raisons).toEqual(['mot-clé « cinéma »', 'heure lue', '« demain »'])
  })
})
