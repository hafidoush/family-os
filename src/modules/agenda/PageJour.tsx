/**
 * Page du jour (prototype) + ce que Family OS sait de la journée :
 * repas, activité (mercredi et vacances), vacances et fériés en ligne discrète.
 */
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { modifierElement } from '../../core/evenements/ficheEvenement'
import { TacheService } from '../maison/services/TacheService'
import { getInfoJour } from '../../shared/utils/calendrierScolaire'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Ck, DayCard, F, HCard, Icone, P0, Page, add, cap, evenementsDuJour, monday, tIso, tachesDuJour, useAgenda, useProgressions,
} from './commun'
import { Ligne } from './Modules'
import type { ItemAgenda } from '../../core/agenda/agendaItems'

const NOMS_REPAS: Record<string, string> = { petit_dejeuner: 'Petit-déjeuner', dejeuner: 'Déjeuner', collation: 'Goûter', diner: 'Dîner' }
const ORDRE_REPAS = ['petit_dejeuner', 'dejeuner', 'collation', 'diner']

export function PageJour() {
  const { date } = useParams<{ date: string }>()
  const navigate = useNavigate()
  const k = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : tIso()
  const ws = monday(k)
  const items = useAgenda(ws, add(ws, 6))
  const evs = items ? evenementsDuJour(items, k).filter(e => !e.discret) : []
  const discrets = items ? [...evenementsDuJour(items, k).filter(e => e.discret).map(e => e.titre),
    ...items.filter(i => (i.source === 'periode' || i.source === 'ferie') && i.date <= k && (i.dateFin ?? i.date) >= k).map(i => i.titre)] : []
  const taches = items ? tachesDuJour(items, k) : []
  const programme = items ? items.filter(i => i.source === 'programme' && i.date === k).sort((a, b) => (a.heure || '99').localeCompare(b.heure || '99')) : []
  const repas = items ? items.filter(i => i.source === 'repas' && i.date === k).sort((a, b) => ORDRE_REPAS.indexOf(a.repas!) - ORDRE_REPAS.indexOf(b.repas!)) : []
  const info = getInfoJour(P0(k))
  const activites = (info.vacances || P0(k).getDay() === 3) && items ? items.filter(i => i.source === 'activite' && i.date === k) : []
  const progs = useProgressions(evs.map(e => e.id))
  const titresEvt = useLiveQuery(async () => {
    const ids = [...new Set([...taches, ...programme].map(x => x.evenementId).filter(Boolean))] as string[]
    const es = await db.evenements.bulkGet(ids)
    return Object.fromEntries(es.filter(Boolean).map(e => [e!.id, e!.titre]))
  }, [taches.map(x => x.cle).join(), programme.map(x => x.cle).join()])
  const left = taches.filter(x => !x.fait).length
  const aller = (d: string) => navigate(`/agenda/jour/${d}`, { replace: true })

  const ligneTache = (x: ItemAgenda) => {
    const retard = !x.fait && x.date < tIso()
    const sous = [F.short(x.date), x.evenementId && titresEvt?.[x.evenementId] ? `${titresEvt[x.evenementId]}${x.source === 'preparer' ? ' · à préparer' : ''}` : null].filter(Boolean).join(' · ')
    return <Ligne key={x.cle} fait={x.fait} titre={x.titre} retard={retard} sous={`${retard ? 'En retard · ' : ''}${sous}`}
      gauche={x.source === 'preparer' ? undefined : <Ck on={!!x.fait} onClick={() => (x.fait ? TacheService.rouvrir(x.sourceId!) : TacheService.completerTache(x.sourceId!))} />}
      style={x.source === 'preparer' ? { paddingLeft: 14 } : undefined}
      droite={x.source === 'preparer' ? <button type="button" className="state st0 press" onClick={() => modifierElement(x.sourceId!, { st: x.fait ? 0 : 2 })}>{x.fait ? 'Emporté' : 'À préparer'}</button> : undefined}
      ouvrir={() => x.evenementId && navigate(`/agenda/evenement/${x.evenementId}/${x.source === 'preparer' ? 'prep' : 'checklist'}`)} />
  }

  return (
    <Page>
      <div className="topbar" style={{ margin: '0 0 8px' }}>
        <button type="button" className="round press" onClick={() => navigate('/agenda')} aria-label="Retour"><Icone nom="left" taille={20} trait={2.2} /></button>
        <span className="arrows">
          <button type="button" className="press" onClick={() => aller(add(k, -1))} aria-label="Jour précédent"><Icone nom="left" taille={20} /></button>
          <button type="button" className="press" onClick={() => aller(add(k, 1))} aria-label="Jour suivant"><Icone nom="right" taille={20} /></button>
        </span>
      </div>
      <div className="mut" style={{ fontWeight: 600 }}>{cap(F.wl(k))}</div>
      <h1 className="dtitle">{F.dm(k)}</h1>
      <div className="mut">{evs.length} événement{evs.length > 1 ? 's' : ''} · {left} tâche{left > 1 ? 's' : ''} à faire</div>
      {discrets.length > 0 && <div className="mut" style={{ fontSize: 13, marginTop: 4 }}>{discrets.join(' · ')}</div>}
      <div className="strip">
        {Array.from({ length: 7 }, (_, i) => add(ws, i)).map(d => {
          const has = items ? evenementsDuJour(items, d).length > 0 || tachesDuJour(items, d).length > 0 : false
          return (
            <button key={d} type="button" className={`press${d === k ? ' on' : ''}${has ? ' has' : ''}`} onClick={() => aller(d)}>
              <small>{F.wd(d).charAt(0).toUpperCase()}</small><b>{P0(d).getDate()}</b>
            </button>
          )
        })}
      </div>
      {evs.length > 0 && <>
        <div className="sec"><h2>Événements</h2></div>
        {evs.map((e, ix) => ix
          ? <HCard key={e.id} o={e} p={progs?.[e.id]} ouvrir={() => navigate(`/agenda/evenement/${e.id}?date=${e.debut}`)} />
          : <DayCard key={e.id} o={e} p={progs?.[e.id]} ouvrir={() => navigate(`/agenda/evenement/${e.id}?date=${e.debut}`)} />)}
      </>}
      {programme.length > 0 && <>
        <div className="sec"><h2>Au programme</h2></div>
        <div>{programme.map(x => (
          <div key={x.cle} className="tli"><span className="t">{x.heure || '—'}</span><span className="ln" />
            <button type="button" className="c press" onClick={() => navigate(`/agenda/evenement/${x.evenementId}/programme`)}>
              <b>{x.titre}</b><small>{titresEvt?.[x.evenementId!] ?? ''}{x.note ? ` · ${x.note}` : ''}</small>
            </button>
          </div>
        ))}</div>
      </>}
      <div className="sec" style={{ alignItems: 'center' }}>
        <h2>À faire ce jour</h2>
        <button type="button" className="round press" onClick={() => ouvrirAjoutRapide({ date: k })} aria-label="Ajouter une tâche" style={{ boxShadow: 'none', background: 'transparent' }}><Icone nom="plus" taille={22} trait={2} /></button>
      </div>
      {taches.length ? <div className="list">{taches.map(ligneTache)}</div> : <div className="card empty">Rien à faire ce jour-là.</div>}
      {repas.length > 0 && <>
        <div className="sec"><h2>Repas</h2></div>
        <div className="list">{repas.map(r => <Ligne key={r.cle} titre={r.titre} sous={NOMS_REPAS[r.repas!]} style={{ paddingLeft: 14 }} />)}</div>
      </>}
      {activites.length > 0 && <>
        <div className="sec"><h2>Activité</h2></div>
        <div className="list">{activites.map(a => <Ligne key={a.cle} titre={a.titre} sous={a.heure} style={{ paddingLeft: 14 }} ouvrir={() => navigate('/activites-du-jour')} />)}</div>
      </>}
      <button type="button" className="addbtn press" onClick={() => ouvrirAjoutRapide({ date: k, onglet: 'evenement' })}><Icone nom="plus" taille={20} trait={2.2} /> Ajouter un événement</button>
    </Page>
  )
}
