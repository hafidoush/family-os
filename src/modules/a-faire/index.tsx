/**
 * FAMILY OS — À faire (phase 2)
 * Trois vues : Tâches, Courses, Achats. Courses et Achats sont les écrans
 * existants (mêmes données). Les tâches du Ménage gardent leur propre espace.
 */
import { lazy, Suspense } from 'react'
import { EnTetePage } from '../../shared/components/layout/EnTetePage/EnTetePage'
import { usePersistedTab } from '../../shared/hooks/usePersistedTab'
import { CoursesModule } from '../cuisine/components/courses/CoursesModule'
import { ListeTaches } from './ListeTaches'
import './afaire.css'

const Achats = lazy(() => import('../achats'))

type Vue = 'taches' | 'courses' | 'achats'
const VUES: { cle: Vue; nom: string }[] = [
  { cle: 'taches', nom: 'Tâches' },
  { cle: 'courses', nom: 'Courses' },
  { cle: 'achats', nom: 'Achats' },
]

export default function AFairePage() {
  const [vue, setVue] = usePersistedTab<Vue>('a-faire', 'taches')
  return (
    <div className="afaire">
      <EnTetePage titre="À faire" />
      <div className="afaire__vues" role="tablist" aria-label="Vues">
        {VUES.map(v => (
          <button key={v.cle} type="button" role="tab" aria-selected={vue === v.cle}
            className={`afaire__vue${vue === v.cle ? ' afaire__vue--active' : ''}`} onClick={() => setVue(v.cle)}>
            {v.nom}
          </button>
        ))}
      </div>
      <div className="afaire__contenu">
        {vue === 'taches' && <ListeTaches />}
        {vue === 'courses' && <CoursesModule />}
        {vue === 'achats' && <Suspense fallback={null}><Achats /></Suspense>}
      </div>
    </div>
  )
}
