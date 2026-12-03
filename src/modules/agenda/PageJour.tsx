/**
 * Page du jour (prototype) + ce que Family OS sait de la journée :
 * repas, activité (mercredi et vacances), vacances et fériés en ligne discrète.
 */
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { modifierElement } from '../../core/evenements/ficheEvenement'
import { TacheService } from '../maison/services/TacheService'
import { getInfoJour, typeDeJour } from '../../shared/utils/calendrierScolaire'
import { estSortieDuMois } from '../../core/agenda/calendrierScolaireAgenda'
import { PHRASE_FIN } from '../../core/maSemaine/contenus'
import { Frise, ResumeJournee } from './Frise'
import { CATEGORIES_EVENEMENT, styleTeinte } from '../../shared/utils/categoriesEvenement'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Ck, F, Icone, P0, Page, Thumb, add, cap, evenementsDuJour, monday, tIso, tachesDuJour, useAgenda,
} from './commun'
import { Ligne } from './Modules'
import { LignePrieresJour } from '../../shared/components/Prieres/Prieres'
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
  const taches = items ? tachesDuJour(items, k) : []
  const t = typeDeJour(P0(k))
  const sortie = items?.find(i => i.source === 'evenement' && i.sourceId && estSortieDuMois(i.sourceId) && i.date === k)
  const bandeaux: { cle: string; icone: string; titre: string; sous?: string; style: React.CSSProperties; ouvrir?: () => void }[] = [
    ...(t.vacances ? [{ cle: 'vac', icone: 'backpack', titre: t.vacances, sous: 'planning des jours à la maison', style: styleTeinte('ambre') }] : []),
    ...(t.ferie ? [{ cle: 'ferie', icone: 'cal', titre: `Férié : ${t.ferie}`, sous: 'pas d\u2019école', style: styleTeinte('ambre') }] : []),
    ...(sortie ? [{ cle: 'sortie', icone: 'party', titre: sortie.titre, sous: 'la sortie du mois', style: styleTeinte('vert'), ouvrir: () => navigate(`/agenda/evenement/${sortie.sourceId}?date=${k}`) }] : []),
    ...(items ? evenementsDuJour(items, k).filter(e => e.discret && !e.id.startsWith('vacances-') && !e.id.startsWith('ferie-'))
      .map(e => ({ cle: e.id, icone: CATEGORIES_EVENEMENT[e.categorie].icone, titre: e.titre, sous: 'période', style: styleTeinte(CATEGORIES_EVENEMENT[e.categorie].teinte), ouvrir: () => navigate(`/agenda/evenement/${e.id}?date=${e.debut}`) })) : []),
  ]
  // Sans heure ou sur plusieurs jours : en bandeau ; avec heure : dans la frise
  const joursEntiers = evs.filter(e => !estSortieDuMois(e.id) && (!e.heure || e.debut !== e.fin))
  const programme = items ? items.filter(i => i.source === 'programme' && i.date === k) : []
  const repas = items ? items.filter(i => i.source === 'repas' && i.date === k).sort((a, b) => ORDRE_REPAS.indexOf(a.repas!) - ORDRE_REPAS.indexOf(b.repas!)) : []
  const info = getInfoJour(P0(k))
  const activites = (info.vacances || P0(k).getDay() === 3) && items ? items.filter(i => i.source === 'activite' && i.date === k) : []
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
      <LignePrieresJour date={k} />
      <div className="mut">{evs.length} événement{evs.length > 1 ? 's' : ''} · {left} tâche{left > 1 ? 's' : ''} à faire</div>

      <div className="strip">
        {Array.from({ length: 7 }, (_, i) => add(ws, i)).map(d => {
          const has = items ? evenementsDuJour(items, d).length > 0 || tachesDuJour(items, d).length > 0 : false
          return (
            <button key={d} type="button" className={`press${d === k ? ' on' : ''}${has ? ' has' : ''}`} onClick={() => aller(d)}>
              <small>{F.wd(d).charAt(0).toUpperCase()}</small><b>{P0(d).getDate()}</b>
              <small className="ms-type">{(() => { const t = typeDeJour(P0(d)); return t.type === 'ecole' ? 'ÉCOLE' : t.vacances ? 'VAC.' : 'MAISON' })()}</small>
            </button>
          )
        })}
      </div>
      {/* Bandeaux : vacances, férié, sortie du mois, puis les événements sans heure ou sur plusieurs jours */}
      {bandeaux.map(b => (
        <button key={b.cle} type="button" className="ms-bandeau press" style={b.style} onClick={b.ouvrir} disabled={!b.ouvrir}>
          <Icone nom={b.icone} taille={20} /><span><b>{b.titre}</b>{b.sous ? ` · ${b.sous}` : ''}</span>
        </button>
      ))}
      {joursEntiers.map(e => (
        <button key={e.id + e.debut} type="button" className="ms-bandeau press" style={{ background: 'var(--surface)', boxShadow: 'var(--sh-card)' }}
          onClick={() => navigate(`/agenda/evenement/${e.id}?date=${e.debut}`)}>
          <Thumb o={e} className="ms-evt__vignette" taille={16} />
          <span><b>{e.titre}</b> · {e.debut !== e.fin ? `jusqu'au ${F.dm(e.fin)}` : 'toute la journée'}</span>
        </button>
      ))}

      <ResumeJournee k={k} />

      <div className="sec"><h2>La journée</h2></div>
      {items && <Frise k={k} items={items} />}

      <div className="sec" style={{ alignItems: 'center' }}>
        <h2>À faire ce jour</h2>
        <button type="button" className="round press" onClick={() => ouvrirAjoutRapide({ date: k, depuisJour: true })} aria-label="Ajouter une tâche" style={{ boxShadow: 'none', background: 'transparent' }}><Icone nom="plus" taille={22} trait={2} /></button>
      </div>
      {taches.length ? <div className="list">{taches.map(ligneTache)}</div> : <div className="card empty">Rien à faire ce jour-là.</div>}
      {activites.length > 0 && <>
        <div className="sec"><h2>Activité</h2></div>
        <div className="list">{activites.map(a => <Ligne key={a.cle} titre={a.titre} sous={a.heure} style={{ paddingLeft: 14 }} ouvrir={() => navigate('/activites-du-jour')} />)}</div>
      </>}
      <button type="button" className="addbtn press" onClick={() => ouvrirAjoutRapide({ date: k, onglet: 'evenement', depuisJour: true })}><Icone nom="plus" taille={20} trait={2.2} /> Ajouter un événement</button>
      <p className="mut" style={{ fontSize: 12.5, marginTop: 16 }}>{PHRASE_FIN}</p>
    </Page>
  )
}
