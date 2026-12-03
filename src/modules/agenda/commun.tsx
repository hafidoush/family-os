/**
 * Agenda — briques communes, reprises du prototype « Notre vie de famille ».
 * Couleurs : palette Family OS (fond transparent, contour, texte foncé).
 */
import { photoAffichee, estSansPhoto } from '../../core/photos/photoEvenement'
import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { createPortal } from 'react-dom'
import { adressePhoto, type TaillePhoto } from '../../core/photos/photosEvenements'
import { adresseBib, estBib } from '../../core/photos/bibliotheque'
import { contenuEvenement, delai, progression, type ContenuEvenement } from '../../core/evenements/ficheEvenement'
import { db } from '../../core/db/database'
import { Icone } from '../../shared/components/IconeAgenda/IconeAgenda'
import { CADRAGES, CATEGORIES_EVENEMENT, categorieEvenement, positionPhoto, styleTeinte } from '../../shared/utils/categoriesEvenement'
import { getAgendaItems, type ItemAgenda } from '../../core/agenda/agendaItems'
import type { CadragePhoto, CategorieEvenement, Evenement } from '../../shared/types'

export { Icone }

// ─── Dates (heure locale) ────────────────────────────────────────────────────
export const P0 = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) }
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const add = (s: string, n: number) => { const d = P0(s); d.setDate(d.getDate() + n); return iso(d) }
export const dd = (a: string, b: string) => Math.round((P0(a).getTime() - P0(b).getTime()) / 864e5)
export const tIso = () => iso(new Date())
export const monday = (s: string) => add(s, -((P0(s).getDay() + 6) % 7))
const fmt = (o: Intl.DateTimeFormatOptions, s: string) => new Intl.DateTimeFormat('fr-FR', o).format(P0(s))
export const F = {
  short: (s: string) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }, s),
  dm: (s: string) => fmt({ day: 'numeric', month: 'long' }, s),
  long: (s: string) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }, s),
  wd: (s: string) => fmt({ weekday: 'short' }, s).replace('.', ''),
  full: (s: string) => fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, s),
  d: (s: string) => fmt({ day: 'numeric' }, s),
  ms: (s: string) => fmt({ month: 'short' }, s),
  dms: (s: string) => fmt({ day: 'numeric', month: 'short' }, s),
  wl: (s: string) => fmt({ weekday: 'long' }, s),
  ml: (s: string) => fmt({ month: 'long' }, s),
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export function plage(debut: string, fin: string): string {
  if (debut === fin) return F.short(debut)
  return P0(debut).getMonth() === P0(fin).getMonth() ? `${F.d(debut)} – ${F.dm(fin)}` : `${F.dm(debut)} – ${F.dm(fin)}`
}

// ─── Occurrence affichable d'un événement ────────────────────────────────────
/** Un événement tel qu'affiché : une occurrence (les anniversaires reviennent chaque année). */
export interface Occ {
  id: string; titre: string; debut: string; fin: string; categorie: CategorieEvenement; photoId?: string
  photoFocus?: CadragePhoto; photoCadrage?: { x: number; y: number }; heure?: string; lieu?: string; discret: boolean
}

// ─── Teintes ─────────────────────────────────────────────────────────────────
export const teinteCat = (c: CategorieEvenement) => styleTeinte(CATEGORIES_EVENEMENT[c].teinte)

// ─── Photo ───────────────────────────────────────────────────────────────────
export function usePhoto(photoId: string | undefined, taille: TaillePhoto): string | null {
  // Bibliothèque intégrée : adresse connue tout de suite (pas de clignotement)
  if (estSansPhoto(photoId)) photoId = undefined
  const immediate = estBib(photoId) ? adresseBib(photoId, taille) : null
  const [url, setUrl] = useState<string | null>(immediate)
  useEffect(() => {
    let actif = true
    if (estBib(photoId)) { setUrl(adresseBib(photoId, taille)); return }
    setUrl(null)
    if (photoId) adressePhoto(photoId, taille).then(u => { if (actif) setUrl(u) }).catch(() => {})
    return () => { actif = false }
  }, [photoId, taille])
  return url
}

export function Thumb({ o, className = '', taille = 26, grande }: { o: Pick<Occ, 'categorie' | 'photoId' | 'photoFocus'> & { photoCadrage?: Occ['photoCadrage'] }; className?: string; taille?: number; grande?: boolean }) {
  const url = usePhoto(o.photoId, grande ? 'couverture' : 'calendrier')
  const c = CATEGORIES_EVENEMENT[o.categorie]
  return (
    <span className={`thumb ${className}`} style={styleTeinte(c.teinte)}>
      {url ? <img src={url} alt="" loading="lazy" style={{ objectPosition: positionPhoto(o) }} /> : <Icone nom={c.icone} taille={taille} trait={1.6} />}
    </span>
  )
}

export function Ck({ on, onClick, label }: { on: boolean; onClick: () => void; label?: string }) {
  return (
    <button type="button" className={`ck${on ? ' on' : ''}`} onClick={onClick} aria-label={label ?? (on ? 'Décocher' : 'Cocher')}>
      <span>{on && <Icone nom="check" taille={14} trait={3} />}</span>
    </button>
  )
}

export function TagCat({ c }: { c: CategorieEvenement }) {
  return <span className="tag" style={teinteCat(c)}>{CATEGORIES_EVENEMENT[c].libelle}</span>
}

// ─── Progression des événements ──────────────────────────────────────────────
export function useContenu(id: string | undefined, occurrence?: string): ContenuEvenement | undefined {
  return useLiveQuery(() => (id ? contenuEvenement(id, occurrence) : undefined), [id, occurrence])
}
/** Progression de plusieurs événements (cartes de liste). */
export function useProgressions(ids: string[]): Record<string, { faits: number; total: number; pourcent: number }> | undefined {
  return useLiveQuery(async () => {
    const r: Record<string, { faits: number; total: number; pourcent: number }> = {}
    const evts = await db.evenements.bulkGet(ids)
    for (const e of evts) if (e) r[e.id] = progression(await contenuEvenement(e.id), e.modulesActifs ?? [])
    return r
  }, [ids.join(',')])
}

// ─── Cartes ──────────────────────────────────────────────────────────────────
export function HCard({ o, p, ouvrir }: { o: Occ; p?: { total: number; pourcent: number }; ouvrir: () => void }) {
  return (
    <button type="button" className="hcard card press" onClick={ouvrir}>
      <Thumb o={o} />
      <span>
        <h3>{o.titre}</h3>
        <p>{plage(o.debut, o.fin)} · {delai(o.debut, o.fin)}</p>
        {!!p?.total && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="bar" style={{ flex: 1 }}><i style={{ width: `${p.pourcent}%` }} /></span>
            <span className="mut" style={{ fontWeight: 700, fontSize: 13 }}>{p.pourcent} %</span>
          </span>
        )}
      </span>
    </button>
  )
}

export function restants(p?: { faits: number; total: number }): string | null {
  if (!p?.total) return null
  const l = p.total - p.faits
  return l ? `${l} préparatif${l > 1 ? 's' : ''} restant${l > 1 ? 's' : ''}` : 'Tout est prêt'
}

export function DayCard({ o, p, ouvrir }: { o: Occ; p?: { faits: number; total: number }; ouvrir: () => void }) {
  const r = restants(p)
  return (
    <button type="button" className="bigcard card press" onClick={ouvrir}>
      <Thumb o={o} taille={40} grande />
      <div className="body">
        <h3 style={{ fontSize: 22 }}>{o.titre}</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <span className="meta" style={{ margin: 0 }}>
            {o.heure ? <><Icone nom="clock" taille={18} />{o.heure}</> : <><Icone nom="pin" taille={18} />{o.lieu || plage(o.debut, o.fin)}</>}
          </span>
          <span style={{ fontWeight: 600, color: 'var(--text2)' }}>Voir l'événement</span>
        </div>
        {r && <div className="mut" style={{ fontSize: 13, marginTop: 8, fontWeight: 600 }}>{r}</div>}
      </div>
    </button>
  )
}

export function BigCard({ o, p, ouvrir }: { o: Occ; p?: { faits: number; total: number; pourcent: number }; ouvrir: () => void }) {
  const r = restants(p)
  return (
    <button type="button" className="bigcard card press" onClick={ouvrir}>
      <Thumb o={o} taille={40} grande />
      <div className="body">
        <TagCat c={o.categorie} />
        <h3>{o.titre}</h3>
        <div className="mut" style={{ fontSize: 14 }}>{plage(o.debut, o.fin)}{o.heure ? ` · ${o.heure}` : ''}{o.lieu ? ` · ${o.lieu}` : ''}</div>
        {p?.total ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, margin: '12px 0 6px', fontWeight: 700 }}>
              <span>{r}</span><span className="mut">{delai(o.debut, o.fin)}</span>
            </div>
            <span className="bar"><i style={{ width: `${p.pourcent}%` }} /></span>
          </>
        ) : <div className="mut" style={{ fontSize: 13, marginTop: 8, fontWeight: 700 }}>{delai(o.debut, o.fin)}</div>}
      </div>
    </button>
  )
}

/** Ajout directement dans une liste (ligne pointillée « + »). */
export function Inline({ placeholder, ajouter }: { placeholder: string; ajouter: (t: string) => Promise<unknown> }) {
  const [v, setV] = useState('')
  return (
    <form className="inl" onSubmit={async e => { e.preventDefault(); const t = v.trim(); if (!t) return; setV(''); await ajouter(t) }}>
      <span className="ck"><span><Icone nom="plus" taille={14} trait={2.4} /></span></span>
      <input value={v} onChange={e => setV(e.target.value)} placeholder={placeholder} autoComplete="off" enterKeyHint="done" aria-label={placeholder} />
    </form>
  )
}

// ─── Toast « Annuler » (4 secondes) ──────────────────────────────────────────
type Toast = { texte: string; annuler?: () => unknown } | null
let poser: ((t: Toast) => void) | null = null
export function toast(texte: string, annuler?: () => unknown) { poser?.({ texte, annuler }) }
export function ZoneToast() {
  const [t, setT] = useState<Toast>(null)
  useEffect(() => {
    let minut: number | undefined
    poser = x => { window.clearTimeout(minut); setT(x); minut = window.setTimeout(() => setT(null), 4000) }
    return () => { poser = null; window.clearTimeout(minut) }
  }, [])
  if (!t) return null
  // Au niveau de <body>, comme les feuilles : sinon le panneau du jour le recouvre
  return createPortal(
    <div className="ag-toast" role="status">
      <span>{t.texte}</span>
      {t.annuler && <button type="button" onClick={() => { const a = t.annuler!; setT(null); a() }}>Annuler</button>}
    </div>,
    document.body,
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="ag"><div className="wrap page">{children}</div></div>
}

export function occDeEvenement(e: Evenement, debut?: string): Occ {
  const d = debut ?? iso(new Date(e.dateDebut))
  const duree = e.dateFin ? Math.max(0, dd(iso(new Date(e.dateFin)), iso(new Date(e.dateDebut)))) : 0
  return {
    id: e.id, titre: e.titre, debut: d, fin: add(d, duree), categorie: categorieEvenement(e),
    photoId: photoAffichee(e), photoFocus: e.photoFocus, photoCadrage: e.photoCadrage, heure: e.journeeEntiere ? undefined : e.heureDebut, lieu: e.lieu, discret: !!e.discret,
  }
}

// ─── Projection (getAgendaItems) en occurrences ──────────────────────────────
export function occDeItem(i: ItemAgenda): Occ {
  return {
    id: i.sourceId!, titre: i.titre, debut: i.date, fin: i.dateFin ?? i.date, categorie: i.categorie ?? 'famille',
    photoId: i.photoId, photoFocus: i.photoFocus, photoCadrage: i.photoCadrage, heure: i.heure, lieu: i.lieu, discret: i.discret,
  }
}
export function useAgenda(debut: string, fin: string): ItemAgenda[] | undefined {
  return useLiveQuery(() => getAgendaItems(debut, fin), [debut, fin])
}
/** Événements (occurrences) qui recouvrent un jour, les discrets à la fin. */
/**
 * Règle de couverture d'un jour (cahier, section 4) : ta photo avant une photo
 * de la bibliothèque, un événement à heure avant « toute la journée », le plus
 * tôt, puis l'ordre de création. Les périodes de plusieurs jours restent en bande
 * et ne prennent jamais la case.
 */
export function ordreCouverture(evs: Occ[]): Occ[] {
  const perso = (o: Occ) => (o.photoId && !estBib(o.photoId) ? 0 : 1)
  return evs.map((o, i) => ({ o, i })).sort((x, y) =>
    perso(x.o) - perso(y.o) || (x.o.heure ? 0 : 1) - (y.o.heure ? 0 : 1)
    || (x.o.heure ?? '99').localeCompare(y.o.heure ?? '99') || x.i - y.i).map(x => x.o)
}

export function evenementsDuJour(items: ItemAgenda[], k: string): Occ[] {
  return items.filter(i => i.source === 'evenement' && i.date <= k && (i.dateFin ?? i.date) >= k)
    .map(occDeItem).sort((a, b) => (a.discret ? 1 : 0) - (b.discret ? 1 : 0) || a.debut.localeCompare(b.debut))
}
/** Tâches datées du jour : Checklist (liste centrale) et À préparer. */
export function tachesDuJour(items: ItemAgenda[], k: string): ItemAgenda[] {
  return items.filter(i => (i.source === 'tache' || i.source === 'preparer') && i.date === k)
}
