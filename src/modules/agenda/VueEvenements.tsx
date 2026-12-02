/** Onglet Événements (prototype) : à venir en grandes cartes photo, passés repliés. */
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../core/db/database'
import { finISO } from '../../core/evenements/ficheEvenement'
import { BigCard, HCard, Page, add, occDeEvenement, occDeItem, tIso, useAgenda, useProgressions, type Occ } from './commun'

export function VueEvenements() {
  const navigate = useNavigate()
  const t = tIso()
  const futurs = useAgenda(t, add(t, 365))
  const passes = useLiveQuery(() => db.evenements.filter(e => !e.deletedAt && !e.archive && !e.recurrence && finISO(e) < t).toArray(), [t])
  const avenir = useMemo(() => {
    const vus = new Set<string>(), r: Occ[] = []
    for (const i of futurs ?? []) if (i.source === 'evenement' && !i.discret && !i.sourceId!.startsWith('sortie-mercredi-') && !vus.has(i.sourceId!)) { vus.add(i.sourceId!); r.push(occDeItem(i)) }
    return r
  }, [futurs])
  const passesOcc = (passes ?? []).map(e => occDeEvenement(e)).sort((a, b) => b.debut.localeCompare(a.debut))
  const progs = useProgressions([...avenir, ...passesOcc].map(o => o.id))
  const ouvrir = (o: Occ) => navigate(`/agenda/evenement/${o.id}?date=${o.debut}`)
  return (
    <Page>
      <h1 style={{ fontSize: 30, fontWeight: 800, marginTop: 8 }}>Événements</h1>
      <div className="mut" style={{ marginBottom: 18 }}>Tous vos projets de famille.</div>
      {avenir.length ? avenir.map(o => <BigCard key={o.id + o.debut} o={o} p={progs?.[o.id]} ouvrir={() => ouvrir(o)} />) : <div className="card empty">Aucun événement à venir.</div>}
      {passesOcc.length > 0 && <details className="done-sec"><summary>Passés ({passesOcc.length}) ›</summary>{passesOcc.map(o => <HCard key={o.id} o={o} p={progs?.[o.id]} ouvrir={() => ouvrir(o)} />)}</details>}
    </Page>
  )
}
