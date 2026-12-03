/**
 * Page « Journée complète » : même présentation que la vue Semaine
 * (bande de 7 jours, frise horaire), plus ce que Family OS sait de la journée :
 * repas, activité (mercredi et vacances), vacances et fériés en ligne discrète.
 */
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { modifierElement } from '../../core/evenements/ficheEvenement'
import { TacheService } from '../maison/services/TacheService'
import { getInfoJour } from '../../shared/utils/calendrierScolaire'
import { estSortieDuMois } from '../../core/agenda/calendrierScolaireAgenda'
import { PHRASE_FIN } from '../../core/maSemaine/contenus'
import { ResumeJournee } from './Frise'
import { BandeSemaine, JourSemaine } from './Semaine'
import { styleTeinte } from '../../shared/utils/categoriesEvenement'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Ck, F, Icone, P0, Page, add, cap, evenementsDuJour, monday, tIso, tachesDuJour, useAgenda,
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
  const sortie = items?.find(i => i.source === 'evenement' && i.sourceId && estSortieDuMois(i.sourceId) && i.date === k)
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

      {/* Même présentation que la vue Semaine : bande de 7 jours, puis la frise horaire */}
      <div className="sem">
        <BandeSemaine debut={ws} items={items ?? []} choisi={k} choisir={aller} />
        {sortie && (
          <button type="button" className="ms-bandeau press" style={styleTeinte('vert')} onClick={() => navigate(`/agenda/evenement/${sortie.sourceId}?date=${k}`)}>
            <Icone nom="party" taille={20} /><span><b>{sortie.titre}</b> · la sortie du mois</span>
          </button>
        )}
        {items && <JourSemaine k={k} items={items} pleinePage />}
      </div>

      <ResumeJournee k={k} />

      {repas.length > 0 && <>
        <div className="sec"><h2>Au menu</h2></div>
        <div className="list">{repas.map(r => <Ligne key={r.cle} titre={r.titre} sous={NOMS_REPAS[r.repas!]} style={{ paddingLeft: 14 }} ouvrir={() => navigate('/cuisine')} />)}</div>
      </>}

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
