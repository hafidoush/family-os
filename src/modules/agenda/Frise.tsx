/**
 * « Ma semaine » dans la page du jour : comment la journée se déroule.
 * Les blocs viennent du modèle de journée (École, Maison en semaine, Maison le
 * week-end) ; l'Agenda s'affiche par-dessus (événements à heure dans leur bloc,
 * étapes de Programme à leur heure). Aucun rouge, aucun retard, aucun score.
 */
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../core/db/database'
import type { ItemAgenda } from '../../core/agenda/agendaItems'
import { estSortieDuMois } from '../../core/agenda/calendrierScolaireAgenda'
import { ID_MODELE, blocEnCours, duree, heureAffichee, minutes, quartDHeure, repartition, typeModele } from '../../core/maSemaine/modeles'
import { MENAGE_QUOTIDIEN, METEOS, ROUTINE_COUCHER, SORTIE_METEO, type Meteo } from '../../core/maSemaine/contenus'
import { selectTasksForToday } from '../menage/engine/menageEngine'
import { typeDeJour } from '../../shared/utils/calendrierScolaire'
import type { BlocJournee, FamilleBloc, ModeleJournee } from '../../shared/types'
import { PAUSE, exceptionDuJour, type ExceptionRoutine } from '../../core/maSemaine/exceptions'
import { Icone, P0, Thumb, occDeItem, tIso } from './commun'
import { RepereFrise, useHorairesJour } from '../../shared/components/Prieres/Prieres'
import { useRamadan } from '../../shared/hooks/usePrieres'
import { PRIERES, hhmm, jourParis, type NomPriere } from '../../core/prieres/prieres'

export const TEINTE_FAMILLE: Record<FamilleBloc, string> = { travail: 'lavande', maison: 'ambre', enfants: 'vert', moi: 'orange', nuit: 'violet' }
const LIBELLE: Record<string, string> = { travail: 'Travail', maison: 'Maison', enfants: 'Enfants', moi: 'Pour toi' }

function lireMeteo(): Meteo { try { return (localStorage.getItem('ms_meteo') as Meteo) || 'sun' } catch { return 'sun' } }

/** Données du modèle du jour (partagées avec le résumé et la ligne « Maintenant »). */
/**
 * Modèle de journée d'un jour. Étape 8 : pendant un séjour réglé sur « pause »
 * ou sur un autre modèle (`routinePendant`), c'est lui qui compte ; les
 * modèles ne sont jamais modifiés.
 */
export async function lireModeleDuJour(k: string): Promise<{ modele?: ModeleJournee; exception?: ExceptionRoutine }> {
  const habituel = ID_MODELE[typeModele(P0(k))]
  const exception = exceptionDuJour(await db.evenements.filter(e => !!e.routinePendant).toArray(), k)
  if (exception?.routine === PAUSE) return { exception }
  const remplace = exception ? await db.modelesJournee.get(exception.routine) : undefined
  // Un modèle introuvable (supprimé) : la routine habituelle reste
  return remplace ? { modele: remplace, exception } : { modele: await db.modelesJournee.get(habituel) }
}

export function useModeleDuJour(k: string) {
  const r = useLiveQuery(() => lireModeleDuJour(k), [k])
  const modele = r?.modele
  return { type: modele?.type ?? typeModele(P0(k)), modele, exception: r?.exception, enPause: r?.exception?.routine === PAUSE }
}

/** Minute courante, mise à jour toutes les minutes (seulement si on affiche aujourd'hui). */
export function useMaintenant(actif: boolean): number {
  const lire = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
  const [m, setM] = useState(lire)
  useEffect(() => {
    if (!actif) return
    const t = window.setInterval(() => setM(lire()), 60000)
    return () => window.clearInterval(t)
  }, [actif])
  return m
}

// ─── Résumé : étiquette, barre de répartition, légende, phrase ───────────────
export function ResumeJournee({ k }: { k: string }) {
  const { type, modele } = useModeleDuJour(k)
  const t = typeDeJour(P0(k))
  const semaine = useLiveQuery(async () => {
    // Totaux de travail de la semaine (lundi → dimanche), pour la phrase du bas
    const lundi = P0(k); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7))
    let travail = 0
    for (let i = 0; i < 7; i++) {
      const d = new Date(lundi); d.setDate(lundi.getDate() + i)
      const { modele: m } = await lireModeleDuJour(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
      if (m) travail += repartition(m.blocs).travail
    }
    return travail
  }, [k])
  if (!modele) return null
  const r = repartition(modele.blocs)
  const cles = (Object.keys(r) as (keyof typeof r)[]).filter(c => r[c] > 0)
  const total = cles.reduce((s, c) => s + r[c], 0) || 1
  const etiquette = type === 'ecole' ? 'Jour d’école' : t.vacances ? 'Vacances' : 'Jour à la maison'
  const phrase = r.travail > 0
    ? `Sur la semaine : ${quartDHeure(semaine ?? 0)} de travail, une machine par jour, toute la maison nettoyée.`
    : 'Pas de travail aujourd’hui. Deux sorties et un temps calme.'
  return (
    <div className="ms-resume card">
      <span className="tag" style={{ ...teinte(type === 'ecole' ? 'travail' : 'enfants') }}>{etiquette}</span>
      <div className="ms-barre" aria-hidden="true">{cles.map(c => <span key={c} style={{ flex: r[c] / total, background: `var(--ag-${TEINTE_FAMILLE[c]}-encre)` }} />)}</div>
      <div className="ms-legende">{cles.map(c => <span key={c}><i style={{ background: `var(--ag-${TEINTE_FAMILLE[c]}-encre)` }} />{LIBELLE[c]} <b>{quartDHeure(r[c])}</b></span>)}</div>
      <p className="mut" style={{ margin: '10px 0 0', fontSize: 13 }}>{phrase}</p>
    </div>
  )
}

const teinte = (f: FamilleBloc) => ({
  background: `var(--ag-${TEINTE_FAMILLE[f]}-fond)`, borderColor: `var(--ag-${TEINTE_FAMILLE[f]}-bord)`, color: `var(--ag-${TEINTE_FAMILLE[f]}-encre)`,
})

// ─── La frise ────────────────────────────────────────────────────────────────
export function Frise({ k, items }: { k: string; items: ItemAgenda[] }) {
  const navigate = useNavigate()
  const { type, modele, exception, enPause } = useModeleDuJour(k)
  const estAujourdhui = k === tIso()
  const maintenant = useMaintenant(estAujourdhui)
  const [meteo, setMeteo] = useState<Meteo>(lireMeteo)
  const [routineOuverte, setRoutineOuverte] = useState(false)
  const enfants = useLiveQuery(() => db.membres.filter(m => m.actif && !m.deletedAt && m.role === 'enfant').toArray()
    .then(l => l.sort((a, b) => a.prenom.localeCompare(b.prenom)).map(m => m.prenom)), [])
  const menageDuJour = useLiveQuery(async () => {
    const toutes = await db.taches.filter(x => x.moduleOrigine === 'maison' && !x.deletedAt && !x.archive).toArray()
    return selectTasksForToday(toutes, P0(k)).map(x => x.titre)
  }, [k])
  const prieres = useHorairesJour(k)
  const ramadan = useRamadan(k)
  if (enPause && exception) return (
    <button type="button" className="card frise-pause press" onClick={() => navigate(`/agenda/evenement/${exception.evenementId}`)}>
      <Icone nom="luggage" taille={20} />
      <span><b>Ma semaine est en pause</b><small>Pendant « {exception.titre} ». Elle reprend toute seule après.</small></span>
    </button>
  )
  if (!modele) return null

  const blocs = modele.blocs
  const enCours = estAujourdhui ? blocEnCours(blocs, maintenant) : undefined
  const evts = items.filter(i => i.source === 'evenement' && !i.discret && i.date === k && !i.dateFin && i.heure && i.sourceId)
  const sortie = items.find(i => i.source === 'evenement' && i.sourceId && estSortieDuMois(i.sourceId) && i.date === k)
  const programme = items.filter(i => i.source === 'programme' && i.date === k && i.heure)
  const diner = items.find(i => i.source === 'repas' && i.date === k && i.repas === 'diner')
  const indexBloc = (h: string) => {
    const m = minutes(h)
    let idx = blocs.findIndex((b, i) => minutes(b.debut) <= m && (b.fin ? m < minutes(b.fin) : i === blocs.length - 1))
    if (idx < 0) idx = Math.max(0, blocs.filter(b => minutes(b.debut) <= m).length - 1)
    return idx
  }
  const choisirMeteo = (m: Meteo) => { setMeteo(m); try { localStorage.setItem('ms_meteo', m) } catch { /* ignoré */ } }
  const sortieMeteo = SORTIE_METEO[meteo][type === 'ecole' ? 'ecole' : 'maison']
  const jour = String(P0(k).getDay())
  const premier = enfants?.length ? enfants[Math.floor(P0(k).getTime() / 864e5) % enfants.length] : undefined

  // Repères de prière : sur la jonction la plus proche du bloc qui contient l'heure
  // (au-dessus s'il est dans la première moitié, en dessous sinon), jamais sur le texte.
  // La pastille porte l'heure exacte. Avant le premier bloc ou après le dernier : en tête ou en fin.
  type Repere = { p: NomPriere; d: Date }
  const avantBlocs: Record<number, Repere[]> = {}, apresBlocs: Record<number, Repere[]> = {}
  for (const p of PRIERES) {
    if (!prieres) break
    const d = prieres.h[p]
    if (jourParis(d) !== k) continue // Isha après minuit : il appartient à la nuit, pas à la frise du jour
    const m = minutes(hhmm(d))
    const dernier = blocs.length - 1
    const finJour = blocs[dernier].fin ? minutes(blocs[dernier].fin!) : 24 * 60
    if (m < minutes(blocs[0].debut)) { (avantBlocs[0] ??= []).push({ p, d }); continue }
    if (m >= finJour) { (apresBlocs[dernier] ??= []).push({ p, d }); continue }
    const i = indexBloc(hhmm(d))
    const b = blocs[i]
    const fin = b.fin ? minutes(b.fin) : finJour
    const f = fin > minutes(b.debut) ? (m - minutes(b.debut)) / (fin - minutes(b.debut)) : 0
    ;((f < 0.5 ? avantBlocs : apresBlocs)[i] ??= []).push({ p, d })
  }
  const reperes = (l?: Repere[]) => l?.map(r => <RepereFrise key={r.p} p={r.p} d={r.d} ramadan={ramadan} />)

  return (
    <div className="ms-frise">
      {blocs.map((b, i) => {
        const ici = evts.filter(e => !estSortieDuMois(e.sourceId!) && indexBloc(e.heure!) === i)
        const etapes = programme.filter(p => indexBloc(p.heure!) === i)
        const now = enCours?.id === b.id
        let titre = b.titre, texte = b.texte
        let contenu: React.ReactNode = null
        let avantBloc: React.ReactNode = null
        if (b.special === 'zone') titre = `${b.titre} · ${modele.zones?.[jour] || 'au choix'}`
        if (b.special === 'menage-quotidien') {
          const l = menageDuJour?.length ? menageDuJour : MENAGE_QUOTIDIEN
          contenu = <ul className="ms-liste">{l.map(x => <li key={x}>{x}</li>)}</ul>
        }
        if (b.special === 'diner' && diner) contenu = <p className="ms-plat"><Icone nom="utensils" taille={15} /> {diner.titre}</p>
        if (b.special === 'moment' && premier) contenu = <p className="ms-plat">Aujourd'hui, {premier} commence.</p>
        if (b.special === 'routine') contenu = <>
          <button type="button" className="ms-plus" style={{ color: teinte(b.famille).color }} onClick={() => setRoutineOuverte(!routineOuverte)} aria-expanded={routineOuverte}>
            {routineOuverte ? 'Masquer les étapes' : 'Voir les 6 étapes'}
          </button>
          {routineOuverte && <ol className="ms-etapes">{ROUTINE_COUCHER.map(([h, n, d]) => <li key={n}><b>{h ? `${h} · ` : ''}{n}</b> <span>{d}</span></li>)}</ol>}
        </>
        if (b.special === 'sortie') {
          if (sortie && type !== 'ecole') {
            titre = `Sortie du mois · ${sortie.titre}`
            texte = ''
            contenu = <CarteEvenement i={sortie} ouvrir={() => navigate(`/agenda/evenement/${sortie.sourceId}?date=${k}`)} />
          } else {
            titre = `${b.titre} · ${sortieMeteo[0]}`
            texte = sortieMeteo[1]
          }
          avantBloc = (
            <div className="ms-meteo-zone">
              <div className="ms-meteo-titre">Météo pour la sortie</div>
              <div className="ms-meteo" role="group" aria-label="Météo">
                {METEOS.map(m => (
                  <button key={m.cle} type="button" className={`press${m.cle === meteo ? ' on' : ''}`} aria-pressed={m.cle === meteo} onClick={() => choisirMeteo(m.cle)}>
                    <Icone nom={m.icone} taille={20} />{m.libelle}
                  </button>
                ))}
              </div>
            </div>
          )
        }
        return (
          <div key={b.id}>
            {avantBloc}
            {reperes(avantBlocs[i])}
            <div className="ms-blk">
              <div className="ms-heure">{heureAffichee(b.debut)}</div>
              <div className={`ms-carte${now ? ' now' : ''}`} style={{ ['--c' as string]: teinte(b.famille).color, ['--cs' as string]: teinte(b.famille).background, ['--cb' as string]: teinte(b.famille).borderColor }}>
                <div className="t">
                  <h3><Icone nom={b.icone} taille={17} /><span>{titre}{now && <span className="ms-now">maintenant</span>}</span></h3>
                  <span className="dur">{duree(b.debut, b.fin)}</span>
                </div>
                {texte && <p>{texte}</p>}
                {contenu}
                {ici.map(e => <CarteEvenement key={e.cle} i={e} blocFin={b.fin} ouvrir={() => navigate(`/agenda/evenement/${e.sourceId}?date=${k}`)} />)}
                {etapes.map(p => (
                  <button key={p.cle} type="button" className="ms-etape press" onClick={() => navigate(`/agenda/evenement/${p.evenementId}/programme`)}>
                    <b>{p.heure ? heureAffichee(p.heure) : ''}</b> {p.titre}{p.note ? <small> · {p.note}</small> : null}
                  </button>
                ))}
              </div>
            </div>
            {reperes(apresBlocs[i])}
          </div>
        )
      })}
    </div>
  )
}

/** Un événement de l'Agenda dans son bloc : vignette, titre, heure (« jusqu'à … » s'il déborde). */
function CarteEvenement({ i, blocFin, ouvrir }: { i: ItemAgenda; blocFin?: string; ouvrir: () => void }) {
  const o = occDeItem(i)
  const fin = i.heureFin
  const deborde = fin && blocFin && minutes(fin) > minutes(blocFin)
  return (
    <button type="button" className="ms-evt press" onClick={ouvrir}>
      <Thumb o={o} className="ms-evt__vignette" taille={16} />
      <span><b>{i.titre}</b><small>{i.heure ? heureAffichee(i.heure) : ''}{deborde ? ` · jusqu'à ${heureAffichee(fin!)}` : ''}</small></span>
    </button>
  )
}
