import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  GROUPE_THEME, THEMES_PHOTO, adresseBib, choisirPhoto, estBib, lireRef, photoPourRang, photosDuTheme, positionCadrage,
  themeActuel, themePhotoDuTexte,
} from '../bibliotheque'
import { normaliser } from '../../agenda/analyseurSaisie'
import { CATEGORIES_EVENEMENT } from '../../../shared/utils/categoriesEvenement'

const fichier = (ref: string, mini = false) => resolve(__dirname, `../../../../public/photos/bib/${ref.slice(4)}${mini ? '-mini' : ''}.webp`)

describe('Bibliothèque v2 : une photo par situation', () => {
  it('71 situations, chacune avec sa photo et sa miniature', () => {
    expect(Object.keys(THEMES_PHOTO)).toHaveLength(71)
    for (const t of Object.keys(THEMES_PHOTO)) {
      const l = photosDuTheme(t)
      expect(l, t).toHaveLength(1)
      expect(existsSync(fichier(l[0])), l[0]).toBe(true)
      expect(existsSync(fichier(l[0], true)), l[0]).toBe(true)
    }
  })
  it('une même photo ne sert pas deux situations', () => {
    const refs = Object.keys(THEMES_PHOTO).map(t => photosDuTheme(t)[0])
    expect(new Set(refs).size).toBe(refs.length)
  })
  it('chaque situation est rangée dans une catégorie qui existe', () => {
    for (const [t, g] of Object.entries(GROUPE_THEME)) expect(g in CATEGORIES_EVENEMENT, t).toBe(true)
  })
  it('chaque catégorie a un thème par défaut qui existe, sauf celles qui gardent leur icône', () => {
    for (const [k, c] of Object.entries(CATEGORIES_EVENEMENT)) {
      if (['sante', 'admin', 'travail', 'rdv'].includes(k)) expect(c.theme, k).toBe('')
      else expect(c.theme in THEMES_PHOTO, c.libelle).toBe(true)
    }
  })
})

describe('Références', () => {
  it('nouvelles références, avec tiret', () => {
    expect(estBib('bib:marche-de-noel_01')).toBe(true)
    expect(lireRef('bib:marche-de-noel_01')).toEqual({ theme: 'marche-de-noel', numero: 1 })
    expect(adresseBib('bib:marche-de-noel_01', 'calendrier')).toMatch(/photos\/bib\/marche-de-noel_01-mini\.webp$/)
    expect(adresseBib('bib:marche-de-noel_01', 'couverture')).toMatch(/photos\/bib\/marche-de-noel_01\.webp$/)
  })
  it('les 48 anciennes photos restent lisibles (bib:musee_03 est utilisée)', () => {
    expect(lireRef('bib:musee_03')).toEqual({ theme: 'musee', numero: 3 })
    expect(lireRef('bib:rdv_02')).toEqual({ theme: 'rdv', numero: 2 })
    expect(existsSync(fichier('bib:musee_03'))).toBe(true)
    expect(adresseBib('bib:sante_01', 'couverture')).toMatch(/sante_01\.webp$/)
  })
  it('refuse ce qui n’existe pas', () => {
    expect(estBib('3f2a-uuid')).toBe(false)
    expect(lireRef('bib:cinema_05')).toBeNull()
    expect(lireRef('bib:inconnu_01')).toBeNull()
    expect(lireRef('bib:marche-de-noel_02')).toBeNull()
  })
  it('anciens thèmes : vers la nouvelle situation, ou aucun pour Rendez-vous et Santé', () => {
    expect(themeActuel('creatif')).toBe('peinture')
    expect(themeActuel('anniversaire')).toBe('gateau-anniversaire')
    expect(themeActuel('cinema')).toBe('cinema')
    expect(themeActuel('rdv')).toBeUndefined()
    expect(themeActuel('sante')).toBeUndefined()
    expect(photosDuTheme('rdv')).toEqual([])
    expect(photosDuTheme('')).toEqual([])
  })
})

describe('Mots du titre → situation (indépendant de la catégorie)', () => {
  const t = (titre: string) => themePhotoDuTexte(normaliser(titre))
  it('le marché de Noël, qu’il soit avec l’école, en sortie ou en voyage', () => {
    expect(t('Marché de Noël de l’école')).toBe('marche-de-noel')
    expect(t('Marché de Noël samedi')).toBe('marche-de-noel')
    expect(t('Week-end à Annecy, marchés de Noël')).toBe('marche-de-noel')
  })
  it('la raclette, en famille ou en amoureux', () => {
    expect(t('Raclette avec mes sœurs')).toBe('raclette')
    expect(t('Raclette en amoureux')).toBe('raclette')
  })
  it('le précis passe avant le général', () => {
    expect(t('Fête foraine avec les enfants')).toBe('fete-foraine')
    expect(t('Kermesse de l’école')).toBe('fete-ecole')
    expect(t('Fête de famille chez Mamie')).toBe('fete-familiale')
    expect(t('Visite chez mamie')).toBe('visite-familiale')
    expect(t('Aïd el-Fitr chez Mamie')).toBe('aid-el-fitr')
    expect(t('Aïd el-Kébir')).toBe('aid-el-adha')
    expect(t('Iftar chez tata')).toBe('iftar')
    expect(t('Anniversaire Amel 🎂')).toBe('gateau-anniversaire')
    expect(t('Anniversaire de maman')).toBe('anniversaire-adulte')
    expect(t('Les 40 ans de Sarah')).toBe('anniversaire-adulte')
    expect(t('Goûter d’anniversaire de Lina')).toBe('fete-enfants')
    expect(t('Faire des crêpes avec les enfants')).toBe('patisserie')
    expect(t('Séjour à la montagne')).toBe('montagne')
    expect(t('Soirée film')).toBe('cinema-maison')
    expect(t('Cinéma avec les enfants')).toBe('cinema')
  })
  it('rien pour une démarche ou un rendez-vous médical', () => {
    expect(t('Dentiste')).toBeUndefined()
    expect(t('Banque')).toBeUndefined()
  })
})

describe('Attribution et séries', () => {
  it('la photo de la situation ; aucune pour un thème sans photo', () => {
    expect(choisirPhoto('raclette', [])).toBe('bib:raclette_01')
    expect(choisirPhoto('rdv', [])).toBeUndefined()
  })
  it('une série garde sa photo (une seule par situation)', () => {
    expect([0, 1, 2].map(r => photoPourRang('bib:bibliotheque_04', r))).toEqual(['bib:bibliotheque_04', 'bib:bibliotheque_04', 'bib:bibliotheque_04'])
  })
  it('une ancienne série v1 continue de tourner parmi ses 3 photos', () => {
    expect([0, 1, 2, 3].map(r => photoPourRang('bib:nature_01', r))).toEqual(['bib:nature_01', 'bib:nature_02', 'bib:nature_03', 'bib:nature_01'])
  })
  it('une photo personnelle ne tourne jamais', () => {
    expect(photoPourRang('perso-1', 5)).toBe('perso-1')
  })
})

describe('Cadrage libre', () => {
  it('point d’intérêt en %, sinon l’ancien cadrage', () => {
    expect(positionCadrage({ x: 40.4, y: 120 }, '50% 50%')).toBe('40% 100%')
    expect(positionCadrage(undefined, '50% 15%')).toBe('50% 15%')
  })
})
