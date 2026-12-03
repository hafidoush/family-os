import { describe, expect, it } from 'vitest'
import { carteModule, echeanceRelative, prochaineAction } from '../tableauEvenement'
import type { ContenuEvenement } from '../ficheEvenement'
import type { ElementEvenement, Tache } from '../../../shared/types'

const t = (titre: string, statut: Tache['statut'], echeance?: string, cree = '2026-11-01') =>
  ({ id: titre, titre, statut, dateEcheance: echeance ? new Date(`${echeance}T00:00:00`) : undefined, createdAt: new Date(cree) }) as unknown as Tache
const el = (type: ElementEvenement['type'], texte: string, p: Partial<ElementEvenement> = {}) => ({ id: texte, type, texte, ...p }) as ElementEvenement
const contenu = (p: Partial<ContenuEvenement>): ContenuEvenement => ({ taches: [], courses: [], elements: [], ...p })

describe('Cartes du tableau de bord : vrais compteurs', () => {
  it('Préparatifs : faits / total et restants', () => {
    expect(carteModule('checklist', contenu({ taches: [t('a', 'fait'), t('b', 'a_faire'), t('c', 'a_faire')] }), {}))
      .toEqual({ grand: '1', sur: '/ 3', pourcent: 33, lignes: ['2 restantes'] })
  })
  it('À préparer & emporter : emportés / total, et ce qui reste', () => {
    const c = contenu({ elements: [el('prep', 'Gâteau', { st: 0 }), el('prep', 'Cadeaux', { st: 1 }), el('prep', 'Sac', { st: 2 })] })
    expect(carteModule('prep', c, {})).toMatchObject({ grand: '1', sur: '/ 3', lignes: ['Gâteau · à préparer', 'Cadeaux · prêt'] })
  })
  it('Invités : personnes confirmées sur les personnes non déclinées', () => {
    const c = contenu({ elements: [el('invites', 'Famille A', { st: 1, nb: 4 }), el('invites', 'Famille B', { st: 0, nb: 3 }), el('invites', 'C', { st: 2, nb: 2 })] })
    expect(carteModule('invites', c, {})).toEqual({ grand: '4', sur: '/ 7', lignes: ['confirmés · 1 en attente'] })
  })
  it('Programme : 3 premières étapes dans l’ordre des heures', () => {
    const c = contenu({ elements: [el('programme', 'Gâteau', { time: '16:30' }), el('programme', 'Accueil', { time: '15:00' }), el('programme', 'Jeux', { time: '15:30' }), el('programme', 'Départ', { time: '18:00' })] })
    expect(carteModule('programme', c, {})).toEqual({ etapes: [{ heure: '15:00', texte: 'Accueil' }, { heure: '15:30', texte: 'Jeux' }, { heure: '16:30', texte: 'Gâteau' }], lignes: ['+1 étape'] })
  })
  it('Budget : dépensé sur prévu', () => {
    expect(carteModule('budget', contenu({ elements: [el('budget', 'Déco', { price: 64 })] }), { budget: 120 })).toMatchObject({ grand: '64 €', pourcent: 53, lignes: ['sur 120 € prévus'] })
  })
  it('espaces vides : un mot simple, pas de zéro', () => {
    expect(carteModule('checklist', contenu({}), {})).toEqual({ lignes: ['Aucune tâche pour l’instant'] })
  })
})

describe('Prochaine action', () => {
  it('le préparatif non fait le plus proche ; sans échéance en dernier', () => {
    const r = prochaineAction([t('sans date', 'a_faire'), t('fait', 'fait', '2026-12-01'), t('J-2', 'a_faire', '2026-12-04'), t('J-5', 'a_faire', '2026-12-01')])
    expect(r?.tache.titre).toBe('J-5')
    expect(r?.echeance).toBe('2026-12-01')
  })
  it('rien à faire : null', () => {
    expect(prochaineAction([t('a', 'fait')])).toBeNull()
  })
  it('échéance relative', () => {
    expect(echeanceRelative('2026-12-06', '2026-12-06')).toBe('Jour J')
    expect(echeanceRelative('2026-12-05', '2026-12-06')).toBe('La veille')
    expect(echeanceRelative('2026-12-04', '2026-12-06')).toBe('J-2')
    expect(echeanceRelative('2026-12-08', '2026-12-06')).toBe('Après l’événement')
  })
})

describe('Espaces montrés sur la fiche (étape 10)', () => {
  it('un espace jamais activé mais qui contient quelque chose reste visible', async () => {
    const { modulesAffiches } = await import('../ficheEvenement')
    const c = { taches: [{ id: 't' }], courses: [], elements: [{ id: 'v', type: 'valises' }] } as never
    expect(modulesAffiches({ modulesActifs: ['programme'] }, c)).toEqual(['programme', 'checklist', 'valises'])
    expect(modulesAffiches({}, { taches: [], courses: [], elements: [] })).toEqual([])
  })
})
