/**
 * À faire › Tâches — liste centrale des tâches (option A), au design et au
 * fonctionnement du prototype : groupes En retard, Aujourd'hui, Cette semaine
 * (7 jours), Plus tard, Sans date ; trois compteurs ; filtre par événement.
 * Inclut les éléments datés « À préparer » des événements. Hors Ménage.
 */
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../core/db/database'
import { newEntity } from '../../core/db/helpers'
import { jourISO } from '../../core/agenda/agendaItems'
import { etapeSuivante, finISO } from '../../core/evenements/ficheEvenement'
import { TacheService } from '../maison/services/TacheService'
import { CATEGORIES_EVENEMENT, categorieEvenement, styleTeinte } from '../../shared/utils/categoriesEvenement'
import { Ck, F, Inline, add, usePhoto } from '../agenda/commun'
import { Ligne } from '../agenda/Modules'
import type { ElementEvenement, Evenement, Tache } from '../../shared/types'
import '../agenda/agenda.css'

interface Item { cle: string; titre: string; date?: string; fait: boolean; evenementId?: string; prep?: ElementEvenement; tache?: Tache }
type Groupe = 'late' | 'today' | 'week' | 'later' | 'none'

export function groupeTache(t: Pick<Tache, 'dateEcheance'>, aujourdhui: string): 'retard' | 'aujourdhui' | 'avenir' | 'sansdate' {
  if (!t.dateEcheance) return 'sansdate'
  const j = jourISO(new Date(t.dateEcheance))
  return j < aujourdhui ? 'retard' : j === aujourdhui ? 'aujourdhui' : 'avenir'
}

export function ListeTaches() {
  const navigate = useNavigate()
  const [filtre, setFiltre] = useState('all')
  const t = jourISO(new Date()), wk = add(t, 7)
  const donnees = useLiveQuery(async () => {
    const [taches, preps, evts] = await Promise.all([
      db.taches.filter(x => !x.deletedAt && !x.archive && x.moduleOrigine !== 'maison' && !x.parentTache && x.statut !== 'fait').toArray(),
      db.elementsEvenement.filter(x => x.type === 'prep' && !x.deletedAt && !x.archive && (x.st ?? 0) < 2).toArray(),
      db.evenements.filter(e => !e.deletedAt && !e.archive).toArray(),
    ])
    return { taches, preps, evts }
  }, [])
  const evParId = useMemo(() => new Map((donnees?.evts ?? []).map(e => [e.id, e])), [donnees])

  const B: Record<Groupe, Item[]> = { late: [], today: [], week: [], later: [], none: [] }
  const items: Item[] = [
    ...(donnees?.taches ?? []).map(x => ({ cle: x.id, titre: x.titre, date: x.dateEcheance ? jourISO(new Date(x.dateEcheance)) : undefined, fait: false, evenementId: x.evenementAssocie, tache: x })),
    ...(donnees?.preps ?? []).filter(x => evParId.has(x.evenementId)).map(x => ({ cle: x.id, titre: x.texte, date: x.date || undefined, fait: false, evenementId: x.evenementId, prep: x })),
  ]
  for (const x of items) {
    if (filtre !== 'all' && x.evenementId !== filtre) continue
    if (!x.date) B.none.push(x); else if (x.date < t) B.late.push(x); else if (x.date === t) B.today.push(x); else if (x.date <= wk) B.week.push(x); else B.later.push(x)
  }
  const avenir = (donnees?.evts ?? []).filter(e => e.recurrence || finISO(e) >= t).sort((a, b) => +new Date(a.dateDebut) - +new Date(b.dateDebut))
  const sauter = (id: string, repli: string) => (document.getElementById(id) ?? document.getElementById(repli))?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const ligne = (x: Item) => {
    const e = x.evenementId ? evParId.get(x.evenementId) : undefined
    const retard = !!x.date && x.date < t
    const sous = [x.date ? `${retard ? 'En retard · ' : ''}${F.short(x.date)}` : null, e ? `${e.titre}${x.prep ? ' · à préparer' : ''}` : null].filter(Boolean).join(' · ')
    return <Ligne key={x.cle} titre={x.titre} retard={retard} sous={sous || undefined}
      style={x.prep ? { paddingLeft: 14 } : undefined}
      gauche={x.prep ? undefined : <Ck on={false} onClick={() => TacheService.completerTache(x.cle)} />}
      droite={x.prep ? <EtatPrep x={x.prep} /> : e ? <Mini e={e} /> : undefined}
      ouvrir={() => e && navigate(`/agenda/evenement/${e.id}/${x.prep ? 'prep' : 'checklist'}`)} />
  }
  const bloc = (id: string, titre: string, arr: Item[], rouge?: boolean) => arr.length > 0 && (
    <div key={id}>
      <div className={`grp${rouge ? ' red' : ''}`} id={id}>{titre}</div>
      <div className="list">{arr.sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(ligne)}</div>
    </div>
  )
  const vide = !Object.values(B).some(a => a.length)

  return (
    <div className="ag" style={{ background: 'transparent', minHeight: 0, paddingBottom: 0 }}>
      <div className="wrap" style={{ paddingTop: 0 }}>
        <div className="mut">Une chose à la fois.</div>
        <div className="stat3">
          <button type="button" onClick={() => sauter('g-late', 'g-late')}><b style={{ color: 'var(--danger)' }}>{B.late.length}</b><small>En retard</small></button>
          <button type="button" onClick={() => sauter('g-today', 'g-week')}><b>{B.today.length + B.week.length}</b><small>Cette semaine</small></button>
          <button type="button" onClick={() => sauter('g-later', 'g-none')}><b>{B.later.length + B.none.length}</b><small>Plus tard</small></button>
        </div>
        <div className="cats" style={{ flexWrap: 'nowrap', overflowX: 'auto', margin: '14px -20px 0', padding: '0 20px 4px', scrollbarWidth: 'none' }}>
          <button type="button" className={filtre === 'all' ? 'on' : ''} onClick={() => setFiltre('all')} style={{ background: 'var(--surface)', flex: 'none' }}>Tous</button>
          {avenir.map(e => (
            <button key={e.id} type="button" className={filtre === e.id ? 'on' : ''} onClick={() => setFiltre(e.id)}
              style={{ ...styleTeinte(CATEGORIES_EVENEMENT[categorieEvenement(e)].teinte), flex: 'none' }}>{e.titre}</button>
          ))}
        </div>
        {bloc('g-late', 'En retard', B.late, true)}{bloc('g-today', 'Aujourd’hui', B.today)}{bloc('g-week', 'Cette semaine', B.week)}
        {bloc('g-later', 'Plus tard', B.later)}{bloc('g-none', 'Sans date', B.none)}
        {vide && donnees && <div className="card empty" style={{ marginTop: 18 }}>Tout est fait.</div>}
        <div className="grp">Ajouter</div>
        <div className="list">
          <Inline placeholder="Ajouter une tâche" ajouter={x => db.taches.add(newEntity<Tache>({ titre: x, statut: 'a_faire', moduleOrigine: 'dashboard', recurrence: false, archive: false }))} />
        </div>
      </div>
    </div>
  )
}

function Mini({ e }: { e: Evenement }) {
  const url = usePhoto(e.photoId, 'calendrier')
  const s = styleTeinte(CATEGORIES_EVENEMENT[categorieEvenement(e)].teinte)
  return url ? <img className="mthumb" src={url} alt="" /> : <span className="mthumb" style={s} />
}

const STP = ['À préparer', 'Prêt', 'Emporté'], TEINTES = ['', 'ambre', 'vert']
function EtatPrep({ x }: { x: ElementEvenement }) {
  const st = x.st ?? 0, t = TEINTES[st]
  return <button type="button" className={`state press${t ? '' : ' st0'}`} style={t ? styleTeinte(t) : undefined} onClick={() => etapeSuivante(x)}>{STP[st]}</button>
}
