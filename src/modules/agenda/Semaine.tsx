/**
 * Vue Semaine (refonte Agenda v2, étape 4, maquette « Vue Semaine ») :
 * bande de 7 jours, puis la frise horaire du jour choisi.
 *
 * - Les blocs de Ma semaine sont pâles et en pointillés : le cadre habituel,
 *   jamais modifié. Les événements passent au premier plan.
 * - Pointillés fins = prières.
 * - Toucher un créneau vide ouvre l'ajout rapide à ce jour et à cette heure.
 */
import { useNavigate } from 'react-router-dom'
import type { ItemAgenda } from '../../core/agenda/agendaItems'
import { estSortieDuMois } from '../../core/agenda/calendrierScolaireAgenda'
import { minutes } from '../../core/maSemaine/modeles'
import { disposer } from '../../core/agenda/disposition'
import { PRIERES, LIBELLES, hhmm, jourParis } from '../../core/prieres/prieres'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { useHorairesJour } from '../../shared/components/Prieres/Prieres'
import { typeDeJour } from '../../shared/utils/calendrierScolaire'
import { CATEGORIES_EVENEMENT, styleTeinte } from '../../shared/utils/categoriesEvenement'
import { TEINTE_FAMILLE, useMaintenant, useModeleDuJour } from './Frise'
import {
  F, Icone, P0, Thumb, add, cap, evenementsDuJour, occDeItem, ordreCouverture, tIso, tachesDuJour, usePhoto, type Occ,
} from './commun'

// ─── Bande de 7 jours (composant unique : vue Semaine et accueil) ────────────
export function BandeSemaine({ debut, items, choisi, choisir }: { debut: string; items: ItemAgenda[]; choisi: string; choisir: (k: string) => void }) {
  const t = tIso()
  return (
    <div className="bs" role="tablist" aria-label="Jours de la semaine">
      {Array.from({ length: 7 }, (_, i) => add(debut, i)).map(k => {
        const couv = ordreCouverture(evenementsDuJour(items, k).filter(e => !e.discret && e.debut === e.fin && !estSortieDuMois(e.id)))[0]
        return <JourBande key={k} k={k} o={couv} on={k === choisi} today={k === t} choisir={() => choisir(k)} />
      })}
    </div>
  )
}

function JourBande({ k, o, on, today, choisir }: { k: string; o?: Occ; on: boolean; today: boolean; choisir: () => void }) {
  const url = usePhoto(o?.photoId, 'calendrier')
  const c = o ? CATEGORIES_EVENEMENT[o.categorie] : undefined
  return (
    <button type="button" role="tab" aria-selected={on} className={`press${on ? ' on' : ''}${today ? ' td' : ''}`} onClick={choisir}
      aria-label={`${F.long(k)}${o ? `, ${o.titre}` : ''}`}>
      <small>{cap(F.wd(k)).slice(0, 3)}</small>
      <span className="sn">{P0(k).getDate()}</span>
      {o && c
        ? <span className="sth" style={styleTeinte(c.teinte)}>{url ? <img src={url} alt="" /> : <Icone nom={c.icone} taille={14} trait={2} />}</span>
        : <span className="sth none" />}
    </button>
  )
}

// ─── Le jour choisi : en-tête, journée entière, tâches, frise horaire ────────
const DEBUT = 7 * 60, FIN = 22 * 60, H = 56 // 56 px par heure, de 7 h à 22 h
const haut = (m: number) => ((Math.min(FIN, Math.max(DEBUT, m)) - DEBUT) / 60) * H
const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
/** « 09:30 » → « 9 h 30 », « 15:00 » → « 15 h » */
const fh = (h: string) => { const [a, b] = h.split(':'); return `${Number(a)} h${b && b !== '00' ? ` ${b}` : ''}` }

/** pleinePage : sur la page « Journée complète », la date est déjà en titre
 *  et les tâches ont leur propre liste à cocher, on ne les répète pas. */
export function JourSemaine({ k, items, pleinePage }: { k: string; items: ItemAgenda[]; pleinePage?: boolean }) {
  const navigate = useNavigate()
  const { modele } = useModeleDuJour(k)
  const prieres = useHorairesJour(k)
  const auj = k === tIso()
  const maintenant = useMaintenant(auj)
  const t = typeDeJour(P0(k))
  const typeJour = t.type === 'ecole' ? 'Journée d’école' : t.vacances ? 'Vacances' : 'Journée maison'

  const tous = evenementsDuJour(items, k).filter(e => !estSortieDuMois(e.id))
  const periodes = tous.filter(e => e.discret || e.debut !== e.fin)
  const sansHeure = tous.filter(e => !e.discret && e.debut === e.fin && !e.heure)
  const taches = tachesDuJour(items, k).filter(x => !x.fait)
  const aHeure = items.filter(i => i.source === 'evenement' && !i.discret && i.date === k && !i.dateFin && i.heure && i.sourceId && !estSortieDuMois(i.sourceId))
  const colonnes = disposer(aHeure)
  const ouvrir = (o: Occ) => navigate(`/agenda/evenement/${o.id}?date=${o.debut}`)

  return (
    <>
      {!pleinePage && (
        <div className="sj-tete">
          <h2>{cap(F.long(k))}</h2>
          <button type="button" className="link press" onClick={() => navigate(`/agenda/jour/${k}`)}>Journée complète</button>
        </div>
      )}
      <div className="sj-pills">
        <span className="sj-pill" style={styleTeinte(t.type === 'ecole' ? 'vert' : 'ambre')}>{typeJour}</span>
        {periodes.map(p => (
          <button key={p.id + p.debut} type="button" className="sj-pill press" style={styleTeinte(CATEGORIES_EVENEMENT[p.categorie].teinte)} onClick={() => ouvrir(p)}>{p.titre}</button>
        ))}
      </div>

      {sansHeure.length > 0 && (
        <div className="sj-chips">
          {sansHeure.map(e => (
            <button key={e.id + e.debut} type="button" className="sj-chip press" onClick={() => ouvrir(e)}>
              <Thumb o={e} className="sj-mini" taille={12} />{e.titre} · toute la journée
            </button>
          ))}
        </div>
      )}
      {!pleinePage && taches.length > 0 && <>
        <div className="sj-chips">
          {taches.map(x => <span key={x.cle} className="sj-chip"><Icone nom="todo" taille={14} />{x.titre}</span>)}
        </div>
        <p className="sj-note">Tâches sans horaire : elles ne sont pas placées dans un créneau.</p>
      </>}

      <div className="sj-frise" style={{ height: (FIN - DEBUT) / 60 * H }}>
        {Array.from({ length: (FIN - DEBUT) / 60 + 1 }, (_, i) => DEBUT + i * 60).map(m => (
          <span key={m}><span className="hr" style={{ top: haut(m) }}>{m / 60} h</span><i className="hl" style={{ top: haut(m) }} /></span>
        ))}
        {Array.from({ length: (FIN - DEBUT) / 30 }, (_, i) => DEBUT + i * 30).map(m => (
          <button key={m} type="button" className="slot" style={{ top: haut(m), height: H / 2 }} aria-label={`Ajouter le ${F.long(k)} à ${fh(hh(m))}`}
            onClick={() => ouvrirAjoutRapide({ date: k, heure: hh(m), onglet: 'evenement', depuisJour: true })} />
        ))}
        {modele?.blocs.map((b, i) => {
          const de = minutes(b.debut)
          const a = b.fin ? minutes(b.fin) : (modele.blocs[i + 1] ? minutes(modele.blocs[i + 1].debut) : FIN)
          if (a <= DEBUT || de >= FIN || b.famille === 'nuit') return null
          const st = styleTeinte(TEINTE_FAMILLE[b.famille])
          return (
            <div key={b.id} className="blk" style={{ top: haut(de) + 1, height: Math.max(14, haut(a) - haut(de) - 2), background: st.background, borderColor: st.borderColor, color: st.color }}>
              {b.titre} <span>· {fh(b.debut)}</span>
            </div>
          )
        })}
        {prieres && PRIERES.map(p => {
          const d = prieres.h[p]
          if (jourParis(d) !== k) return null
          const m = minutes(hhmm(d))
          if (m < DEBUT || m > FIN) return null
          return <i key={p} className="pr" style={{ top: haut(m) }}><b>{LIBELLES[p]} {fh(hhmm(d))}</b></i>
        })}
        {colonnes.map(({ i, col, nb }) => {
          const o = occDeItem(i)
          const de = minutes(i.heure!), a = i.heureFin && minutes(i.heureFin) > de ? minutes(i.heureFin) : de + 60
          return (
            <button key={i.cle} type="button" className="evc press" onClick={() => ouvrir(o)}
              style={{ top: haut(de), height: Math.max(48, haut(a) - haut(de)), left: `calc(6px + (100% - 10px) * ${col / nb})`, width: `calc((100% - 10px) / ${nb} - 4px)` }}>
              <Thumb o={o} className="sj-mini" taille={14} />
              <span><b>{i.titre}</b><small>{fh(i.heure!)}{i.heureFin ? ` – ${fh(i.heureFin)}` : ''}</small></span>
            </button>
          )
        })}
        {auj && maintenant >= DEBUT && maintenant <= FIN && <i className="now" style={{ top: haut(maintenant) }} />}
      </div>
    </>
  )
}
