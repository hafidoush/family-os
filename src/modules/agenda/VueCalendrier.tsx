/** Calendrier : vue Mois (mosaïque de photos) et vue Semaine, puis « Prochainement ». */
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CATEGORIES_EVENEMENT, styleTeinte } from '../../shared/utils/categoriesEvenement'
import {
  F, HCard, Icone, P0, Page, Thumb, add, cap, dd, evenementsDuJour, iso, monday, occDeItem, tIso, tachesDuJour,
  teinteCat, useAgenda, useProgressions, usePhoto, type Occ,
  ordreCouverture,
} from './commun'
import { positionPhoto } from '../../shared/utils/categoriesEvenement'
import type { ItemAgenda } from '../../core/agenda/agendaItems'
import { estSortieDuMois } from '../../core/agenda/calendrierScolaireAgenda'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { PanneauJour } from './PanneauJour'

export function VueCalendrier() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const t = tIso()
  const mode = params.get('vue') === 'semaine' ? 'week' : 'month'
  const mois = /^\d{4}-\d{2}$/.test(params.get('mois') ?? '') ? params.get('mois')! : t.slice(0, 7)
  const semaine = /^\d{4}-\d{2}-\d{2}$/.test(params.get('semaine') ?? '') ? monday(params.get('semaine')!) : monday(t)
  const sel = params.get('jour')
  const [slide, setSlide] = useState<'l' | 'r' | null>(null)

  const first = `${mois}-01`
  const m = P0(first)
  const last = iso(new Date(m.getFullYear(), m.getMonth() + 1, 0))
  const start = monday(first)
  const rows = Math.ceil((dd(last, start) + 1) / 7)
  const debut = mode === 'week' ? semaine : start
  const fin = mode === 'week' ? add(semaine, 6) : add(start, rows * 7 - 1)
  const items = useAgenda(debut, fin)
  const futurs = useAgenda(t, add(t, 365))

  const majParams = (f: (p: URLSearchParams) => void) => { const p = new URLSearchParams(params); f(p); setParams(p, { replace: true }) }
  const shift = (n: number) => {
    if (mode === 'week') majParams(p => p.set('semaine', add(semaine, 7 * n)))
    else { const d = new Date(m.getFullYear(), m.getMonth() + n, 1); majParams(p => p.set('mois', iso(d).slice(0, 7))); setSlide(n > 0 ? 'l' : 'r') }
  }
  // Toucher une date : panneau du jour (le mois reste derrière). Appui long : ajout direct sur ce jour.
  const panneau = params.get('panneau') === '1' && sel ? sel : null
  const ouvrirJour = (k: string) => majParams(p => { p.set('jour', k); p.set('panneau', '1') })
  const fermerPanneau = () => majParams(p => p.delete('panneau'))
  const ajoutDirect = (k: string) => { majParams(p => { p.set('jour', k); p.delete('panneau') }); ouvrirAjoutRapide({ date: k, depuisJour: true }) }

  let big: string, yr: number
  if (mode === 'week') {
    const a = semaine, b = add(a, 6)
    big = P0(a).getMonth() === P0(b).getMonth() ? `${F.d(a)} – ${F.d(b)} ${F.ms(b)}` : `${F.dms(a)} – ${F.dms(b)}`
    yr = P0(b).getFullYear()
  } else { big = cap(F.ml(first)); yr = m.getFullYear() }

  // Glissement horizontal (plus de 50 px)
  const tx = useRef<{ x: number; y: number } | null>(null)
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { tx.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const d = tx.current; tx.current = null; if (!d) return
      const dx = e.changedTouches[0].clientX - d.x, dy = e.changedTouches[0].clientY - d.y
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) shift(dx < 0 ? 1 : -1)
    },
  }

  const prochains = useMemo(() => {
    const vus = new Set<string>(), r: Occ[] = []
    for (const i of futurs ?? []) if (i.source === 'evenement' && !i.discret && !estSortieDuMois(i.sourceId!) && !vus.has(i.sourceId!)) { vus.add(i.sourceId!); r.push(occDeItem(i)) }
    return r.slice(0, 3)
  }, [futurs])
  const progs = useProgressions(prochains.map(o => o.id))

  return (
    <Page>
      <div className="eyebrow" style={{ padding: '0 8px', textTransform: 'none', letterSpacing: 0, fontSize: 14, fontWeight: 600 }}>Notre vie de famille</div>
      <div className="calhead">
        <div><h1>{big}</h1><div className="yr">{yr}</div></div>
        <span className="arrows">
          <button type="button" className="press" onClick={() => shift(-1)} aria-label="Précédent"><Icone nom="left" taille={20} /></button>
          <button type="button" className="press" onClick={() => shift(1)} aria-label="Suivant"><Icone nom="right" taille={20} /></button>
        </span>
      </div>
      <div className="tools">
        <button type="button" className="link" onClick={() => majParams(p => { p.delete('mois'); p.delete('semaine'); p.set('jour', t) })}>Aujourd'hui</button>
        <span className="sp" />
        <div className="seg">
          <button type="button" className={mode === 'month' ? 'on' : ''} onClick={() => majParams(p => p.delete('vue'))}>Mois</button>
          <button type="button" className={mode === 'week' ? 'on' : ''} onClick={() => majParams(p => p.set('vue', 'semaine'))}>Semaine</button>
        </div>
      </div>

      {mode === 'week' ? (
        <div className="week" {...swipe}>
          {Array.from({ length: 7 }, (_, i) => add(semaine, i)).map(k => {
            const evs = items ? evenementsDuJour(items, k) : []
            const taches = items ? tachesDuJour(items, k).filter(x => !x.fait) : []
            return (
              <div key={k} className="wrow">
                <button type="button" className={`wnum press${k === t ? ' today' : ''}`} onClick={() => ouvrirJour(k)}>
                  <small>{F.wd(k).toUpperCase()}</small><b>{P0(k).getDate()}</b>
                </button>
                <div className="wlist">
                  {evs.length || taches.length ? (
                    <>
                      {evs.map(e => <LigneSemaine key={e.id + e.debut} o={e} items={items!} ouvrir={() => navigate(`/agenda/evenement/${e.id}?date=${e.debut}`)} />)}
                      {taches.map(x => <button key={x.cle} type="button" className="wtask press" onClick={() => ouvrirJour(k)}>{x.titre}</button>)}
                    </>
                  ) : <span className="mut" style={{ fontSize: 14, paddingTop: 10 }}>Aucun événement</span>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="calwrap">
          <div className="wd">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => <span key={i}>{x}</span>)}</div>
          <div className={`weeks${slide ? ` slide-${slide}` : ''}`} key={mois} {...swipe} onAnimationEnd={() => setSlide(null)}>
            {Array.from({ length: rows }, (_, r) => add(start, r * 7)).map(rs => (
              <div key={rs} className="grid">
                {Array.from({ length: 7 }, (_, i) => add(rs, i)).map(k => (
                  <Case key={k} k={k} items={items ?? []} inMonth={P0(k).getMonth() === m.getMonth()} sel={sel === k} today={k === t} ouvrir={() => ouvrirJour(k)} appuiLong={() => ajoutDirect(k)} />
                ))}
                {items && <Bandes rs={rs} items={items} ouvrir={(o: Occ) => navigate(`/agenda/evenement/${o.id}?date=${o.debut}`)} />}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="sec">
        <h2>Prochainement</h2>
        <button type="button" className="link" style={{ color: 'var(--text2)', fontWeight: 600 }} onClick={() => navigate('/agenda/evenements')}>Tout voir</button>
      </div>
      {prochains.length
        ? prochains.map(o => <HCard key={o.id} o={o} p={progs?.[o.id]} ouvrir={() => navigate(`/agenda/evenement/${o.id}?date=${o.debut}`)} />)
        : <div className="card empty">Aucun événement à venir. Touche + pour en créer un.</div>}
      {panneau && <PanneauJour k={panneau} fermer={fermerPanneau} />}
    </Page>
  )
}

function LigneSemaine({ o, items, ouvrir }: { o: Occ; items: ItemAgenda[]; ouvrir: () => void }) {
  const tk = items.filter(x => (x.source === 'tache' || x.source === 'preparer') && x.evenementId === o.id && !x.fait).length
  return (
    <button type="button" className="wev press" style={teinteCat(o.categorie)} onClick={ouvrir}>
      <b>{o.titre}</b>
      <small>{o.heure ? `${o.heure} · ` : ''}{o.debut !== o.fin ? `jusqu'au ${F.dm(o.fin)} · ` : ''}{tk} tâche{tk > 1 ? 's' : ''}</small>
    </button>
  )
}

/** Appui long (480 ms, tolérance 8 px) ; le toucher qui suit est ignoré. */
function useAppuiLong(action: () => void) {
  const minut = useRef<number>()
  const depart = useRef<[number, number] | null>(null)
  const declenche = useRef(false)
  const stop = () => { window.clearTimeout(minut.current); depart.current = null }
  return {
    declenche,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        declenche.current = false; depart.current = [e.clientX, e.clientY]
        minut.current = window.setTimeout(() => { declenche.current = true; depart.current = null; navigator.vibrate?.(10); action() }, 480)
      },
      onPointerMove: (e: React.PointerEvent) => {
        const d = depart.current; if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 8) stop()
      },
      onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  }
}

function Case({ k, items, inMonth, sel, today, ouvrir, appuiLong }: { k: string; items: ItemAgenda[]; inMonth: boolean; sel: boolean; today: boolean; ouvrir: () => void; appuiLong: () => void }) {
  const long = useAppuiLong(appuiLong)
  const tous = evenementsDuJour(items, k)
  const sortie = tous.find(e => estSortieDuMois(e.id))
  const evs = tous.filter(e => !estSortieDuMois(e.id))
  const jour = evs.filter(e => !e.discret && e.debut === e.fin)
  const main = ordreCouverture(jour)[0]
  const disc = evs.find(e => e.discret)
  const periode = items.find(i => (i.source === 'periode' || i.source === 'ferie') && i.date <= k && (i.dateFin ?? i.date) >= k)
  const extra = jour.length - 1
  const dot = !main && tachesDuJour(items, k).some(x => !x.fait)
  const url = usePhoto(main?.photoId, 'calendrier')
  const style = main ? styleTeinte(CATEGORIES_EVENEMENT[main.categorie].teinte) : undefined
  return (
    <button type="button" onClick={() => { if (long.declenche.current) { long.declenche.current = false; return } ouvrir() }} style={style} {...long.handlers}
      className={`day press${inMonth ? '' : ' out'}${sel ? ' sel' : ''}${main ? ' has' : ''}${main && url ? ' ph' : ''}`}
      aria-label={`${F.long(k)}${evs.length ? `, ${evs.map(e => e.titre).join(', ')}` : ''}`}>
      <span className="dn"><span className={`n${today ? ' today' : ''}`}>{P0(k).getDate()}</span>{extra > 0 && <em>+{extra}</em>}</span>
      <span className="pic">
        {main && (url
          ? <img src={url} alt="" loading="lazy" style={{ objectPosition: positionPhoto(main) }} />
          : <Icone nom={CATEGORIES_EVENEMENT[main.categorie].icone} taille={20} trait={1.7} />)}
        {disc && <>
          <i className="disc" style={{ background: teinteCat(disc.categorie).color }} />
          {k === disc.debut && !main && <span className="moon" style={{ color: teinteCat(disc.categorie).color }}><Icone nom={CATEGORIES_EVENEMENT[disc.categorie].icone} taille={15} trait={2} /></span>}
        </>}
        {!disc && periode && <i className="disc" style={{ background: 'var(--ag-lavande-bord)' }} />}
        {dot && <i className="dot" />}
        {sortie && !main && <span className="sortie" aria-hidden="true"><Icone nom="party" taille={14} trait={1.9} /></span>}
      </span>
    </button>
  )
}

function Bandes({ rs, items, ouvrir }: { rs: string; items: ItemAgenda[]; ouvrir: (o: Occ) => void }) {
  const re = add(rs, 6)
  const longs = items.filter(i => i.source === 'evenement' && !i.discret && i.dateFin && i.date <= re && i.dateFin >= rs).map(occDeItem)
  return (
    <>
      {longs.map(o => {
        const ss = o.debut > rs ? o.debut : rs, se = o.fin < re ? o.fin : re
        return (
          <button key={o.id + o.debut} type="button" className="band press" onClick={() => ouvrir(o)}
            style={{ gridColumn: `${dd(ss, rs) + 1} / span ${dd(se, ss) + 1}`, ...teinteCat(o.categorie) }}>
            <Icone nom={CATEGORIES_EVENEMENT[o.categorie].icone} taille={14} trait={2} /><span>{o.titre}</span>
          </button>
        )
      })}
    </>
  )
}

export { Thumb }
