/**
 * Onglet Événements : à venir en grandes cartes photo, passés repliés.
 * Étape 7 : « Nos rituels » (simple filtre sur les événements répétés, aucune
 * donnée nouvelle) et « Modèles ».
 */
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../core/db/database'
import { finISO } from '../../core/evenements/ficheEvenement'
import { BigCard, F, HCard, Icone, Page, Thumb, add, occDeEvenement, occDeItem, tIso, useAgenda, useProgressions, type Occ } from './commun'
import { occurrences } from '../../core/agenda/agendaItems'
import { estSerie, libelleRepetition, repetitionDe } from '../../core/agenda/series'
import { listerModeles } from '../../core/evenements/modeles'
import { FeuilleCopie } from './Copies'
import type { Evenement } from '../../shared/types'

type Onglet = 'avenir' | 'rituels' | 'modeles'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i

/** Rituel : événement répété créé par la famille (pas les vacances, fériés, sorties du mois ni anniversaires). */
export const estRituel = (e: Evenement) => estSerie(e) && UUID.test(e.id) && e.type !== 'anniversaire' && !e.discret && !e.estModele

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
  const [onglet, setOnglet] = useState<Onglet>('avenir')
  const rituels = useLiveQuery(() => db.evenements.filter(e => !e.deletedAt && !e.archive && estRituel(e)).toArray(), [])
  const modeles = useLiveQuery(() => listerModeles(), [])
  const [modele, setModele] = useState<Evenement | null>(null)
  // Une série coupée (« ce jour et les suivants ») en fait deux : une seule carte par nom,
  // avec la règle la plus récente et la prochaine date des deux ; les rituels terminés ne sont pas montrés
  const ritOcc = useMemo(() => {
    const groupes = new Map<string, { e: Evenement; prochain: string; ouvrirId: string }>()
    for (const e of rituels ?? []) {
      const prochain = occurrences(e, t, add(t, 400))[0]
      if (!prochain) continue
      const k = e.titre.trim().toLowerCase(), g = groupes.get(k)
      const recente = !g || (e.regleRecurrence?.dateDebutRecurrence ?? '') > (g.e.regleRecurrence?.dateDebutRecurrence ?? '') ? e : g.e
      const premier = !g || prochain < g.prochain
      groupes.set(k, { e: recente, prochain: premier ? prochain : g!.prochain, ouvrirId: premier ? e.id : g!.ouvrirId })
    }
    return [...groupes.values()].sort((a, b) => a.prochain.localeCompare(b.prochain))
  }, [rituels, t])
  return (
    <Page>
      <h1 style={{ fontSize: 30, fontWeight: 800, marginTop: 8 }}>Événements</h1>
      <div className="mut" style={{ marginBottom: 14 }}>Tous vos projets de famille.</div>
      <div className="fe-dest" role="tablist" aria-label="Afficher" style={{ marginBottom: 16 }}>
        {([['avenir', 'À venir'], ['rituels', 'Nos rituels'], ['modeles', 'Modèles']] as [Onglet, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={onglet === k} className={`press${onglet === k ? ' on' : ''}`} onClick={() => setOnglet(k)}>{l}</button>
        ))}
      </div>
      {onglet === 'avenir' && <>
        {avenir.length ? avenir.map(o => <BigCard key={o.id + o.debut} o={o} p={progs?.[o.id]} ouvrir={() => ouvrir(o)} />) : <div className="card empty">Aucun événement à venir.</div>}
        {passesOcc.length > 0 && <details className="done-sec"><summary>Passés ({passesOcc.length}) ›</summary>{passesOcc.map(o => <HCard key={o.id} o={o} p={progs?.[o.id]} ouvrir={() => ouvrir(o)} />)}</details>}
      </>}
      {onglet === 'rituels' && (ritOcc.length ? ritOcc.map(({ e, prochain, ouvrirId }) => {
        const r = repetitionDe(e), o = { ...occDeEvenement(e, prochain), id: ouvrirId }
        return (
          <button key={e.id} type="button" className="hcard card press" onClick={() => ouvrir(o)}>
            <Thumb o={o} />
            <span>
              <h3>{e.titre}</h3>
              <p>{r === 'perso' ? 'Se répète' : libelleRepetition(r, e.regleRecurrence?.dateDebutRecurrence ?? prochain)} · prochain : {F.dm(prochain)}</p>
            </span>
          </button>
        )
      }) : <div className="card empty">Les événements qui se répètent (soirée film du vendredi, médiathèque du mercredi…) se retrouvent ici. Choisis « Répéter » en modifiant un événement.</div>)}
      {onglet === 'modeles' && ((modeles ?? []).length ? (modeles ?? []).map(m => {
        const o = occDeEvenement(m)
        return (
          <button key={m.id} type="button" className="hcard m3 card press" onClick={() => setModele(m)}>
            <Thumb o={o} />
            <span><h3>{m.titre}</h3><p>Modèle · touche pour créer un événement</p></span>
            <Icone nom="plus" taille={20} />
          </button>
        )
      }) : <div className="card empty">Aucun modèle pour l’instant. Sur un événement bien préparé, touche « Enregistrer comme modèle » pour le réutiliser.</div>)}
      {modele && <FeuilleCopie e={modele} mode="depuisModele" fermer={() => setModele(null)} ouvrir={(id, d) => navigate(`/agenda/evenement/${id}?date=${d}`)} />}
    </Page>
  )
}
