/**
 * FAMILY OS — Agenda (phase 2)
 * Vues Mois, Semaine et Événements, et la page du jour. Tout est une projection
 * des modules (getAgendaItems) : rien n'est copié. L'ancien Calendrier reste
 * accessible à /calendrier tant que l'équivalence n'est pas vérifiée.
 */
import { Route, Routes, useSearchParams } from 'react-router-dom'
import { ajouterJours, jourISO } from '../../core/agenda/agendaItems'
import { EnTetePage } from '../../shared/components/layout/EnTetePage/EnTetePage'
import { usePersistedTab } from '../../shared/hooks/usePersistedTab'
import { PageJour } from './PageJour'
import { FicheEvenement } from './FicheEvenement'
import { VueEvenements } from './VueEvenements'
import { VueMois } from './VueMois'
import { VueSemaine } from './VueSemaine'
import { lundiDe } from './useAgenda'
import './agenda.css'

type Vue = 'mois' | 'semaine' | 'evenements'
const VUES: { cle: Vue; nom: string }[] = [
  { cle: 'mois', nom: 'Mois' }, { cle: 'semaine', nom: 'Semaine' }, { cle: 'evenements', nom: 'Événements' },
]

function Vues() {
  const [vue, setVue] = usePersistedTab<Vue>('agenda', 'mois')
  const [params, setParams] = useSearchParams()
  const aujourdhui = jourISO(new Date())
  // Le mois et la semaine affichés sont dans l'adresse : le retour depuis un jour y ramène
  const mois = /^\d{4}-\d{2}$/.test(params.get('mois') ?? '') ? params.get('mois')! : aujourdhui.slice(0, 7)
  const semaine = /^\d{4}-\d{2}-\d{2}$/.test(params.get('semaine') ?? '') ? lundiDe(params.get('semaine')!) : lundiDe(aujourdhui)
  const [annee, m] = mois.split('-').map(Number)

  const changerMois = (delta: number) => {
    const d = new Date(annee, m - 1 + delta, 1)
    params.set('mois', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    setParams(params, { replace: true })
  }
  const changerSemaine = (delta: number) => {
    params.set('semaine', ajouterJours(semaine, 7 * delta))
    setParams(params, { replace: true })
  }
  const revenirAujourdhui = () => { params.delete('mois'); params.delete('semaine'); setParams(params, { replace: true }) }

  return (
    <div className="agenda">
      <EnTetePage titre="Agenda" actions={
        <button type="button" className="agenda__aujourdhui" onClick={revenirAujourdhui}>Aujourd'hui</button>
      } />
      <div className="agenda__vues" role="tablist" aria-label="Vues de l'Agenda">
        {VUES.map(v => (
          <button key={v.cle} type="button" role="tab" aria-selected={vue === v.cle}
            className={`agenda__vue${vue === v.cle ? ' agenda__vue--active' : ''}`} onClick={() => setVue(v.cle)}>{v.nom}</button>
        ))}
      </div>
      {vue === 'mois' && <VueMois annee={annee} mois={m - 1} changerMois={changerMois} />}
      {vue === 'semaine' && <VueSemaine lundi={semaine} changerSemaine={changerSemaine} />}
      {vue === 'evenements' && <VueEvenements />}
    </div>
  )
}

export default function AgendaModule() {
  return (
    <Routes>
      <Route index element={<Vues />} />
      <Route path="jour/:date" element={<PageJour />} />
      <Route path="evenement/:id" element={<FicheEvenement />} />
      <Route path="*" element={<Vues />} />
    </Routes>
  )
}
