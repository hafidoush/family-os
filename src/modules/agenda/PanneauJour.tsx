/**
 * Panneau du jour (refonte Agenda v2, étape 2) : toucher une date l'ouvre en bas
 * de l'écran, le mois reste derrière. Ordre validé : date, ajout, événements,
 * tâches, rythme de la journée, journée complète.
 */
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/database'
import { modifierElement } from '../../core/evenements/ficheEvenement'
import { minutes } from '../../core/maSemaine/modeles'
import { estSortieDuMois } from '../../core/agenda/calendrierScolaireAgenda'
import { TacheService } from '../maison/services/TacheService'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { typeDeJour } from '../../shared/utils/calendrierScolaire'
import { Feuille } from './Feuilles'
import { TEINTE_FAMILLE, useMaintenant, useModeleDuJour } from './Frise'
import { Ck, F, Icone, P0, Thumb, cap, evenementsDuJour, ordreCouverture, tIso, tachesDuJour, useAgenda, type Occ } from './commun'
import type { ItemAgenda } from '../../core/agenda/agendaItems'

const ligneEvenement = (o: Occ) =>
  o.debut !== o.fin ? `jusqu’au ${F.dm(o.fin)}` : [o.heure ?? 'toute la journée', o.lieu].filter(Boolean).join(' · ')

/** « Aujourd’hui », « Demain », « Dans 3 jours », « Il y a 2 jours » */
function repere(k: string): string {
  const n = Math.round((P0(k).getTime() - P0(tIso()).getTime()) / 86400000)
  if (n === 0) return 'Aujourd’hui'
  if (n === 1) return 'Demain'
  if (n === -1) return 'Hier'
  if (n === 2) return 'Après-demain'
  return n > 0 ? `Dans ${n} jours` : `Il y a ${-n} jours`
}

export function PanneauJour({ k, fermer }: { k: string; fermer: () => void }) {
  const navigate = useNavigate()
  const items = useAgenda(k, k)
  const evs = items ? ordreCouverture(evenementsDuJour(items, k).filter(e => !e.discret && !estSortieDuMois(e.id))) : []
  const taches = items ? tachesDuJour(items, k) : []
  const restantes = taches.filter(t => !t.fait).length
  const titres = useLiveQuery(async () => {
    const ids = [...new Set(taches.map(x => x.evenementId).filter(Boolean))] as string[]
    const es = await db.evenements.bulkGet(ids)
    return Object.fromEntries(es.filter(Boolean).map(e => [e!.id, e!.titre]))
  }, [taches.map(x => x.cle).join()])

  return (
    <Feuille fermer={fermer} label={`Journée du ${F.long(k)}`} className="pj">
      <div className="pj-tete">
        <div><small>{repere(k)}</small><h2>{cap(F.long(k))}</h2></div>
        <button type="button" className="pj-x press" onClick={fermer} aria-label="Fermer"><Icone nom="x" taille={18} trait={2.2} /></button>
      </div>

      <button type="button" className="pj-ajout press" onClick={() => ouvrirAjoutRapide({ date: k, depuisJour: true })}>
        <span className="pj-plus"><Icone nom="plus" taille={16} trait={2.4} /></span>
        Qu’est-ce que tu veux ajouter ?
      </button>

      <div className="pj-lbl"><span>Événements</span><span>{evs.length || ''}</span></div>
      {evs.length ? evs.map(o => (
        <button key={o.id + o.debut} type="button" className="pj-ev press" onClick={() => navigate(`/agenda/evenement/${o.id}?date=${o.debut}`)}>
          <Thumb o={o} className="pj-vignette" taille={20} grande />
          <span><b>{o.titre}</b><small>{ligneEvenement(o)}</small></span>
        </button>
      )) : <p className="pj-vide">Aucun événement ce jour-là.</p>}

      <div className="pj-lbl"><span>Tâches</span><span>{restantes || ''}</span></div>
      {taches.length ? taches.map(x => <LigneTache key={x.cle} x={x} evenement={x.evenementId ? titres?.[x.evenementId] : undefined} />)
        : <p className="pj-vide">Rien à faire ce jour-là.</p>}

      <div className="pj-lbl"><span>Rythme de la journée</span></div>
      <MiniFrise k={k} items={items ?? []} />

      <button type="button" className="go soft press pj-complete" onClick={() => navigate(`/agenda/jour/${k}`)}>
        <Icone nom="clock" taille={18} /> Ouvrir la journée complète
      </button>
    </Feuille>
  )
}

function LigneTache({ x, evenement }: { x: ItemAgenda; evenement?: string }) {
  const preparer = x.source === 'preparer'
  return (
    <div className={`pj-tk${x.fait ? ' fait' : ''}`}>
      {preparer
        ? <button type="button" className="state st0 press" onClick={() => modifierElement(x.sourceId!, { st: x.fait ? 0 : 2 })}>{x.fait ? 'Emporté' : 'À préparer'}</button>
        : <Ck on={!!x.fait} onClick={() => (x.fait ? TacheService.rouvrir(x.sourceId!) : TacheService.completerTache(x.sourceId!))} />}
      <span className="pj-tt">{x.titre}</span>
      {evenement && <small>{evenement}</small>}
    </div>
  )
}

/** La journée habituelle (Ma semaine) en une barre, de 7 h à 22 h ; un trait par événement à heure. */
function MiniFrise({ k, items }: { k: string; items: ItemAgenda[] }) {
  const { modele } = useModeleDuJour(k)
  const auj = k === tIso()
  const maintenant = useMaintenant(auj)
  if (!modele) return <p className="pj-vide">Journée habituelle non configurée (Espaces › Ma semaine).</p>
  const D = 7 * 60, A = 22 * 60, pos = (m: number) => `${((Math.min(A, Math.max(D, m)) - D) / (A - D)) * 100}%`
  const blocs = modele.blocs.map((b, i) => ({ b, de: minutes(b.debut), a: b.fin ? minutes(b.fin) : (modele.blocs[i + 1] ? minutes(modele.blocs[i + 1].debut) : A) }))
    .filter(x => x.a > D && x.de < A && x.b.famille !== 'nuit')
  const traits = items.filter(i => i.source === 'evenement' && !i.discret && i.date === k && i.heure).map(i => minutes(i.heure!))
  const t = typeDeJour(P0(k))
  const type = t.type === 'ecole' ? 'Journée d’école' : t.vacances ? 'Vacances' : 'Journée maison'
  return (
    <>
      <div className="pj-frise" aria-hidden="true">
        {blocs.map(({ b, de, a }) => (
          <span key={b.id} style={{ left: pos(de), width: `calc(${pos(a)} - ${pos(de)})`, background: `var(--ag-${TEINTE_FAMILLE[b.famille]}-fond)` }} />
        ))}
        {traits.map((m, i) => <i key={i} style={{ left: pos(m) }} />)}
        {auj && maintenant >= D && maintenant <= A && <em style={{ left: pos(maintenant) }} />}
      </div>
      <div className="pj-heures"><span>7 h</span><span>12 h</span><span>17 h</span><span>22 h</span></div>
      <p className="pj-legende">{type} · trait = événement</p>
    </>
  )
}
