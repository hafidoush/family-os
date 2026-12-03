/** Écrans des modules d'un événement (prototype), et la valise d'une personne. */
import { RELATIFS, dateRelative, libelleRelatif } from '../../core/evenements/echeances'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { withUpdate } from '../../core/db/helpers'
import {
  LISTES_DE_BASE, ajouterCourse, ajouterElement, ajouterTache, copierValise, elementsDuType, etapeSuivante, euros,
  ideeEnTache, importerListe, modifierElement, personnes, resume, separerQuantite, supprimer, type ContenuEvenement,
} from '../../core/evenements/ficheEvenement'
import { deplacer, enregistrerOrdre, trierProgramme } from '../../core/evenements/programme'
import { FILTRES_SUGGERES, FILTRE_MENU, filtrerIdees, filtresDes } from '../../core/evenements/inspirations'
import { estSerie, origineOccurrence, preparatifsPrecedents, reprendrePreparatifs } from '../../core/agenda/series'
import { occurrenceAffichee } from './FicheEvenement'
import { SuggestionsValise } from './Sejour'
import { estPeriode } from '../../core/evenements/sejour'
import { ajouterPhoto } from '../../core/photos/photosEvenements'
import { TacheService } from '../maison/services/TacheService'
import { CoursesService } from '../cuisine/services/CoursesService'
import { evenementService } from '../famille/services/evenementService'
import { MODULES, TEINTES_AVATARS, styleTeinte } from '../../shared/utils/categoriesEvenement'
import type { CoursesItem, ElementEvenement, Evenement, ModuleEvenement, Tache, TypeElementEvenement } from '../../shared/types'
import { Ck, F, Icone, Inline, Page, cap, iso, tIso, toast, useContenu, usePhoto } from './commun'
import { Feuille } from './Feuilles'

const STP = ['À préparer', 'Prêt', 'Emporté'], STI = ['En attente', 'Confirmé', 'Décliné']
const TEINTE_ST_PREP = ['', 'ambre', 'vert'], TEINTE_ST_INV = ['', 'vert', 'rose']

function Etat({ x, libelles, teintes }: { x: ElementEvenement; libelles: string[]; teintes: string[] }) {
  const st = x.st ?? 0, t = teintes[st]
  return <button type="button" className={`state press${t ? '' : ' st0'}`} style={t ? styleTeinte(t) : undefined} onClick={() => etapeSuivante(x)}>{libelles[st]}</button>
}

/** Une ligne de liste (prototype .row). */
export function Ligne({ fait, titre, sous, retard, gauche, droite, ouvrir, style }: {
  fait?: boolean; titre: string; sous?: string; retard?: boolean; gauche?: ReactNode; droite?: ReactNode; ouvrir?: () => void; style?: React.CSSProperties
}) {
  return (
    <div className={`row${fait ? ' done' : ''}`} style={style}>
      {gauche}
      <button type="button" className="tx" onClick={ouvrir}><b>{titre}</b>{sous && <small className={retard ? 'late' : ''}>{sous}</small>}</button>
      {droite}
    </div>
  )
}

function Entete({ e, m, sous, retour }: { e: Evenement; m: ModuleEvenement | string; sous: string; retour?: string }) {
  const navigate = useNavigate()
  const titre = retour ?? (e.titre.length > 26 ? `${e.titre.slice(0, 25)}…` : e.titre)
  return (
    <>
      <div className="topbar"><button type="button" className="back" onClick={() => navigate(-1)}><Icone nom="left" taille={20} trait={2.2} /> {titre}</button></div>
      <h1 className="mtitle">{MODULES[m as ModuleEvenement]?.libelle ?? m}</h1>
      <div className="mut">{sous}</div>
    </>
  )
}

type Edition =
  | { genre: 'tache'; tache?: Tache }
  | { genre: 'course'; id?: string }
  | { genre: 'element'; type: TypeElementEvenement; x?: ElementEvenement; who?: string }
  | { genre: 'budget' } | { genre: 'liste'; pour?: string } | { genre: 'recettes' }

export function VueModule() {
  const { id, module } = useParams<{ id: string; module: string }>()
  const e = useLiveQuery(() => (id ? db.evenements.get(id) : undefined), [id])
  const [params] = useSearchParams()
  // Série (étape 7) : préparatifs de l'occurrence ouverte seulement
  const affichee = e ? occurrenceAffichee(e, params.get('date')) : undefined
  const occ = e && affichee && estSerie(e) ? origineOccurrence(e, affichee) : undefined
  const c = useContenu(id, occ)
  const precedents = useLiveQuery(() => (e && occ && module === 'checklist' ? preparatifsPrecedents(e.id, occ) : null), [e?.id, occ, module])
  const [edition, setEdition] = useState<Edition | null>(null)
  const [ordre, setOrdre] = useState(false)
  const [filtre, setFiltre] = useState('')
  const gens = useLiveQuery(() => personnes(), [])
  if (!e || !c || !module) return null
  const m = module as ModuleEvenement
  const t = tIso()
  const fermer = () => setEdition(null)

  let corps: ReactNode = null
  if (m === 'checklist') {
    const open = c.taches.filter(x => x.statut !== 'fait'), done = c.taches.filter(x => x.statut === 'fait')
    const j = (x: Tache) => (x.dateEcheance ? iso(new Date(x.dateEcheance)) : '')
    const late = open.filter(x => j(x) && j(x) < t), soon = open.filter(x => j(x) && j(x) >= t).sort((a, b) => j(a).localeCompare(j(b))), nod = open.filter(x => !j(x))
    const row = (x: Tache) => {
      const d = j(x), fait = x.statut === 'fait', retard = !!d && !fait && d < t
      return <Ligne key={x.id} fait={fait} titre={x.titre} retard={retard} sous={d ? `${retard ? 'En retard · ' : ''}${typeof x.echeanceRelative === 'number' ? `${libelleRelatif(x.echeanceRelative)} · ` : ''}${F.short(d)}` : undefined}
        gauche={<Ck on={fait} onClick={() => (fait ? TacheService.rouvrir(x.id) : TacheService.completerTache(x.id))} />}
        ouvrir={() => setEdition({ genre: 'tache', tache: x })} />
    }
    corps = <>
      <Entete e={e} m={m} sous={resume(m, c, e)} />
      {late.length > 0 && <><div className="grp red">En retard</div><div className="list">{late.map(row)}</div></>}
      {soon.length > 0 && <><div className="grp">À venir</div><div className="list">{soon.map(row)}</div></>}
      <div className="grp">{nod.length ? 'Sans date' : 'Ajouter'}</div>
      <div className="list">{nod.map(row)}<Inline placeholder="Ajouter une tâche" ajouter={x => ajouterTache(e.id, x, undefined, undefined, occ)} /></div>
      {occ && precedents && !c.taches.some(x => x.occurrence === occ) && (
        <button type="button" className="addbtn soft press" onClick={async () => {
          const ids = await reprendrePreparatifs(e.id, precedents.taches, precedents.occurrence, occ, affichee!)
          toast(`${ids.length} préparatif${ids.length > 1 ? 's' : ''} repris`, async () => { for (const i of ids) await supprimer('taches', i) })
        }}><Icone nom="todo" taille={20} /> Reprendre ceux du {F.dm(precedents.occurrence)} ({precedents.taches.length})</button>
      )}
      {occ && <p className="mut" style={{ fontSize: 12, margin: '12px 4px 0' }}>Événement répété : ces préparatifs valent pour le {F.dm(affichee!)} seulement.</p>}
      {done.length > 0 && <details className="done-sec"><summary>Terminées ({done.length}) ›</summary><div className="list">{done.map(row)}</div></details>}
    </>
  } else if (m === 'valises') {
    const it = elementsDuType(c, 'valises'), d = it.filter(x => x.done).length, pp = it.length ? Math.round((d / it.length) * 100) : 0
    corps = <>
      <Entete e={e} m={m} sous={`${d} affaires prêtes sur ${it.length}`} />
      <div className="card" style={{ padding: '16px 18px', margin: '18px 0 14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 10 }}><span>Progression globale</span><span style={{ fontSize: 22, fontWeight: 800, color: 'var(--accent)' }}>{pp} %</span></div>
        <span className="bar"><i style={{ width: `${pp}%` }} /></span>
      </div>
      {(gens ?? []).map((p, ix) => {
        const its = it.filter(x => (x.who || 'Commun') === p.nom), dn = its.filter(x => x.done).length
        return <CartePersonne key={p.nom} nom={p.nom} teinte={TEINTES_AVATARS[ix % 5]} fait={dn} total={its.length} lien={`/agenda/evenement/${e.id}/valises/${encodeURIComponent(p.nom)}`} />
      })}
      <button type="button" className="addbtn soft press" onClick={() => setEdition({ genre: 'liste' })}><Icone nom="todo" taille={20} /> Importer une liste de base</button>
      {estPeriode(e) && <SuggestionsValise e={e} c={c} />}
    </>
  } else if (m === 'prep') {
    const it = elementsDuType(c, 'prep'), n = [0, 1, 2].map(s => it.filter(x => (x.st ?? 0) === s).length)
    corps = <>
      <Entete e={e} m={m} sous="Touche l'étiquette pour passer à l'étape suivante" />
      <div className="stat3">{STP.map((s, ix) => <div key={s}><b style={{ fontSize: 26 }}>{n[ix]}</b><small>{s}</small></div>)}</div>
      <div className="grp">À préparer, puis prêt, puis emporté</div>
      <div className="list">
        {[...it].sort((a, b) => (a.st ?? 0) - (b.st ?? 0) || (a.date || '9').localeCompare(b.date || '9')).map(x => {
          const retard = !!x.date && (x.st ?? 0) < 2 && x.date < t
          return <Ligne key={x.id} titre={x.texte} retard={retard} style={{ paddingLeft: 14 }} sous={x.date ? `${retard ? 'En retard · ' : ''}${F.short(x.date)}` : undefined}
            ouvrir={() => setEdition({ genre: 'element', type: 'prep', x })} droite={<Etat x={x} libelles={STP} teintes={TEINTE_ST_PREP} />} />
        })}
        <Inline placeholder="Ajouter une chose à préparer" ajouter={x => ajouterElement(e.id, 'prep', { texte: x })} />
      </div>
    </>
  } else if (m === 'courses') {
    const open = c.courses.filter(x => !x.coche), done = c.courses.filter(x => x.coche), pp = c.courses.length ? Math.round((done.length / c.courses.length) * 100) : 0
    const qte = (x: ContenuEvenement['courses'][number]) => [
      x.quantite ? `${x.quantite}${x.unite ? ` ${x.unite}` : ''}` : '',
      !x.coche && x.activerLe && x.activerLe > t ? `à acheter à partir du ${F.dm(x.activerLe)}` : '',
    ].filter(Boolean).join(' · ') || undefined
    const row = (x: ContenuEvenement['courses'][number]) => <Ligne key={x.id} fait={x.coche} titre={x.libelle} sous={qte(x)}
      gauche={<Ck on={x.coche} onClick={() => CoursesService.toggleCoche(x.id)} />} ouvrir={() => setEdition({ genre: 'course', id: x.id })} />
    corps = <>
      <Entete e={e} m={m} sous={`${done.length} article${done.length > 1 ? 's' : ''} sur ${c.courses.length} · ${pp} %`} />
      <div style={{ margin: '14px 0' }}><span className="bar"><i style={{ width: `${pp}%` }} /></span></div>
      <div className="list">{open.map(row)}<Inline placeholder="Ajouter un article (ex : lait 2 L)" ajouter={x => ajouterCourse(e.id, x)} /></div>
      {done.length > 0 && <details className="done-sec" open><summary>Dans le panier ({done.length}) ›</summary><div className="list">{done.map(row)}</div></details>}
      <p className="mut" style={{ fontSize: 12, margin: '12px 4px 0' }}>Ces articles sont aussi dans ta liste de courses.</p>
    </>
  } else if (m === 'invites') {
    const it = elementsDuType(c, 'invites')
    const conf = it.filter(x => (x.st ?? 0) === 1).reduce((s, x) => s + (x.nb || 1), 0), tout = it.reduce((s, x) => s + (x.nb || 1), 0)
    corps = <>
      <Entete e={e} m={m} sous="Touche le statut pour le changer" />
      <div className="card" style={{ padding: '18px 20px', margin: '18px 0 14px' }}>
        <b style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-.04em' }}>{conf} / {tout}</b><div className="mut">personnes confirmées</div>
      </div>
      <div className="list">
        {it.map((x, ix) => (
          <Ligne key={x.id} titre={x.texte} sous={`${x.nb || 1} personne${(x.nb || 1) > 1 ? 's' : ''}`} style={{ paddingLeft: 14 }}
            gauche={<span className="av" style={{ width: 36, height: 36, fontSize: 14, ...styleTeinte(TEINTES_AVATARS[ix % 5]) }}>{(x.texte || '?').charAt(0).toUpperCase()}</span>}
            ouvrir={() => setEdition({ genre: 'element', type: 'invites', x })} droite={<Etat x={x} libelles={STI} teintes={TEINTE_ST_INV} />} />
        ))}
        <Inline placeholder="Ajouter un invité ou un foyer" ajouter={x => ajouterElement(e.id, 'invites', { texte: x })} />
      </div>
    </>
  } else if (m === 'idees') {
    const toutes = elementsDuType(c, 'idees'), filtres = filtresDes(toutes), menu = filtre === FILTRE_MENU
    const vues = filtrerIdees(toutes, filtre)
    corps = <>
      <Entete e={e} m={m} sous={menu ? 'Les recettes de Cuisine prévues pour ce jour-là' : 'Ton mini-Pinterest pour cet événement'} />
      <div className="fe-dest" role="radiogroup" aria-label="Filtrer les idées" style={{ marginTop: 14 }}>
        {['', FILTRE_MENU, ...filtres].map(f => (
          <button key={f || 'tout'} type="button" role="radio" aria-checked={filtre === f} className={`press${filtre === f ? ' on' : ''}`} onClick={() => setFiltre(f)}>
            {f === '' ? 'Tout' : f === FILTRE_MENU ? 'Menu' : f}
          </button>
        ))}
      </div>
      <div className="gal" style={{ marginTop: 14 }}>
        {vues.map(x => x.recetteId
          ? <CarteRecette key={x.id} x={x} ouvrir={() => setEdition({ genre: 'element', type: 'idees', x })} />
          : <CarteIdee key={x.id} x={x} ouvrir={() => setEdition({ genre: 'element', type: 'idees', x })} />)}
        <button type="button" className="gcard press" onClick={() => setEdition(menu ? { genre: 'recettes' } : { genre: 'element', type: 'idees', x: filtre ? { filtre } as ElementEvenement : undefined })}>
          <span className="gi" style={{ border: '1.5px dashed var(--border-default)', background: 'transparent' }}>
            <p className="mut" style={{ display: 'grid', justifyItems: 'center', gap: 4 }}><Icone nom={menu ? 'utensils' : 'plus'} taille={26} />{menu ? 'Ajouter une recette' : 'Ajouter une idée'}</p>
          </span>
        </button>
      </div>
      {menu && <p className="mut" style={{ fontSize: 12, margin: '12px 4px 0' }}>Les recettes restent dans Cuisine : touche-en une pour la retrouver.</p>}
    </>
  } else if (m === 'programme') {
    const it = elementsDuType(c, 'programme'), jours = [...new Set(it.map(x => x.date || ''))].sort()
    corps = <>
      <Entete e={e} m={m} sous={ordre ? 'Monte ou descends chaque étape' : 'Une frise simple, heure par heure'} />
      {it.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
          <button type="button" className="link press" onClick={() => setOrdre(!ordre)}>{ordre ? 'Terminé' : 'Réordonner'}</button>
        </div>
      )}
      {jours.length ? jours.map(d => {
        const duJour = trierProgramme(it.filter(x => (x.date || '') === d))
        return (
          <div key={d || 'x'}>
            <div className="grp">{d ? cap(F.long(d)) : 'Sans date'}</div>
            <div>{duJour.map((x, ix) => (
              <div key={x.id} className={`tli${ordre ? ' re' : ''}`}><span className="t">{x.time || '—'}{x.heureFin && <small>{x.heureFin}</small>}</span><span className="ln" />
                {ordre ? (
                  <div className="c re">
                    <b>{x.texte}</b>
                    <span className="fl">
                      <button type="button" className="press" disabled={ix === 0} aria-label={`Monter « ${x.texte} »`} onClick={() => enregistrerOrdre(deplacer(duJour, x.id, -1))}><Fleche haut /></button>
                      <button type="button" className="press" disabled={ix === duJour.length - 1} aria-label={`Descendre « ${x.texte} »`} onClick={() => enregistrerOrdre(deplacer(duJour, x.id, 1))}><Fleche /></button>
                    </span>
                  </div>
                ) : (
                  <button type="button" className="c press" onClick={() => setEdition({ genre: 'element', type: 'programme', x })}>
                    <b>{x.texte}</b>
                    {(x.note || x.responsable) && <small>{[x.responsable && `Avec ${x.responsable}`, x.note].filter(Boolean).join(' · ')}</small>}
                  </button>
                )}
              </div>
            ))}</div>
          </div>
        )
      }) : <div className="card empty" style={{ marginTop: 18 }}>Ajoute les grands moments : départ, arrivée, repas, cérémonie…</div>}
      {!ordre && <button type="button" className="addbtn press" onClick={() => setEdition({ genre: 'element', type: 'programme' })}><Icone nom="plus" taille={20} trait={2.2} /> Ajouter une étape</button>}
    </>
  } else if (m === 'budget') {
    const it = elementsDuType(c, 'budget'), tot = it.reduce((s, x) => s + (x.price || 0), 0), paye = it.filter(x => x.done).reduce((s, x) => s + (x.price || 0), 0)
    const b = e.budget || 0, max = Math.max(1, ...it.map(x => x.price || 0))
    corps = <>
      <Entete e={e} m={m} sous="Touche une dépense pour la modifier" />
      <div className="bud" style={{ margin: '18px 0 14px' }}>
        <div style={{ opacity: .85, fontWeight: 600 }}>Total prévu</div>
        <div className="big">{euros(tot)}</div>
        {b > 0 && <>
          <div style={{ opacity: .85 }}>Sur un budget de {euros(b)}</div>
          <div className="bar"><i style={{ width: `${Math.min(100, (tot / b) * 100)}%` }} /></div>
          <div style={{ fontWeight: 700 }}>{b - tot >= 0 ? `${euros(b - tot)} disponibles` : `${euros(tot - b)} de dépassement`}</div>
        </>}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 14, opacity: .9 }}>
          <span>Déjà payé : {euros(paye)}</span>
          <button type="button" onClick={() => setEdition({ genre: 'budget' })}>{b ? 'Modifier le budget' : 'Fixer un budget'}</button>
        </div>
      </div>
      <div className="list">
        {it.length ? it.map(x => (
          <button key={x.id} type="button" className={`brow${x.done ? ' paid' : ''}`} onClick={() => setEdition({ genre: 'element', type: 'budget', x })}>
            <div className="h"><span>{x.texte}</span><b>{euros(x.price || 0)}</b></div>
            <span className="bar"><i style={{ width: `${((x.price || 0) / max) * 100}%`, background: x.done ? 'var(--accent)' : 'var(--ag-lavande-bord)' }} /></span>
          </button>
        )) : <div className="empty">Aucune dépense pour l'instant.</div>}
      </div>
      <button type="button" className="addbtn press" onClick={() => setEdition({ genre: 'element', type: 'budget' })}><Icone nom="plus" taille={20} trait={2.2} /> Ajouter une dépense</button>
    </>
  }

  return (
    <Page>
      {corps}
      {edition && <FeuilleEdite e={e} c={c} edition={edition} debut={affichee!} occ={occ} fermer={fermer} />}
    </Page>
  )
}

/** Petite flèche (vers le haut ou le bas) pour réordonner. */
function Fleche({ haut }: { haut?: boolean }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={haut ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
}

function CartePersonne({ nom, teinte, fait, total, lien }: { nom: string; teinte: string; fait: number; total: number; lien: string }) {
  const navigate = useNavigate()
  return (
    <button type="button" className="person card press" onClick={() => navigate(lien)}>
      <span className="av" style={styleTeinte(teinte)}>{nom === 'Commun' ? <Icone nom="luggage" taille={22} /> : nom === 'Mon mari' ? 'M' : nom.charAt(0)}</span>
      <span><b>{nom}</b><small>{total ? `${fait} / ${total} affaires` : 'Valise vide'}</small><span className="bar"><i style={{ width: `${total ? (fait / total) * 100 : 0}%` }} /></span></span>
      {total && fait === total ? <span style={{ color: 'var(--accent)' }}><Icone nom="check" taille={22} trait={2.4} /></span> : <Icone nom="right" taille={20} />}
    </button>
  )
}

function CarteIdee({ x, ouvrir }: { x: ElementEvenement; ouvrir: () => void }) {
  const url = usePhoto(x.photoId, 'calendrier')
  return (
    <button type="button" className="gcard press" onClick={ouvrir}>
      <span className="gi" style={url ? undefined : styleTeinte(MODULES.idees.teinte)}>
        {url ? <img src={url} alt="" loading="lazy" /> : <p><Icone nom="sparkle" taille={22} /></p>}
      </span>
      <b>{x.texte}</b>{x.note && <small>{x.note}</small>}
    </button>
  )
}

/** Image d'une recette de Cuisine, en lecture seule (data URL, ou ancien Blob). */
function useImageRecette(recetteId?: string): string | undefined {
  const r = useLiveQuery(() => (recetteId ? db.recettes.get(recetteId) : undefined), [recetteId])
  const url = useMemo(() => (r?.imageData ? undefined : r?.image instanceof Blob ? URL.createObjectURL(r.image) : undefined), [r])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return r?.imageData || url
}

function CarteRecette({ x, ouvrir }: { x: ElementEvenement; ouvrir: () => void }) {
  const url = useImageRecette(x.recetteId)
  return (
    <button type="button" className="gcard press" onClick={ouvrir}>
      <span className="gi" style={url ? undefined : styleTeinte('ambre')}>
        {url ? <img src={url} alt="" loading="lazy" /> : <p><Icone nom="utensils" taille={22} /></p>}
      </span>
      <b>{x.texte}</b><small>Recette · Cuisine{x.note ? ` · ${x.note}` : ''}</small>
    </button>
  )
}

/** Choisir des recettes de Cuisine pour le menu (lecture seule de Cuisine). */
function FeuilleRecettes({ e, c, fermer }: { e: Evenement; c: ContenuEvenement; fermer: () => void }) {
  const [q, setQ] = useState('')
  const recettes = useLiveQuery(() => db.recettes.orderBy('nom').filter(r => !r.archive && !r.deletedAt).toArray(), [])
  const deja = new Set(elementsDuType(c, 'idees').map(x => x.recetteId).filter(Boolean))
  const n = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const liste = (recettes ?? []).filter(r => n(r.nom).includes(n(q.trim())))
  return (
    <Feuille fermer={fermer} label="Ajouter une recette au menu">
      <h2>Ajouter au menu</h2>
      <input className="fld" value={q} onChange={y => setQ(y.target.value)} placeholder="Chercher une recette" autoComplete="off" />
      <div className="rec-l">
        {recettes && !liste.length && <div className="empty">{recettes.length ? 'Aucune recette ne correspond.' : 'Aucune recette dans Cuisine pour l’instant.'}</div>}
        {liste.slice(0, 60).map(r => {
          const pris = deja.has(r.id)
          return (
            <button key={r.id} type="button" className="press" disabled={pris} onClick={async () => {
              // Pas de message : il couvrirait la liste ; la ligne passe à « Au menu »
              await ajouterElement(e.id, 'idees', { texte: r.nom, recetteId: r.id, filtre: FILTRE_MENU })
            }}>
              <span>{r.nom}</span>{pris ? <small>Au menu</small> : <Icone nom="plus" taille={18} />}
            </button>
          )
        })}
      </div>
    </Feuille>
  )
}

/** Valise d'une personne. */
export function VueValise() {
  const { id, who } = useParams<{ id: string; who: string }>()
  const nom = decodeURIComponent(who ?? '')
  const e = useLiveQuery(() => (id ? db.evenements.get(id) : undefined), [id])
  const c = useContenu(id)
  const gens = useLiveQuery(() => personnes(), [])
  const [liste, setListe] = useState(false)
  if (!e || !c) return null
  const its = elementsDuType(c, 'valises').filter(x => (x.who || 'Commun') === nom), d = its.filter(x => x.done).length
  const pp = its.length ? Math.round((d / its.length) * 100) : 0
  const enfant = gens?.find(p => p.nom === nom)?.enfant
  return (
    <Page>
      <div className="topbar"><BoutonRetour texte="Les valises" /></div>
      <h1 className="mtitle">Valise · {nom}</h1><div className="mut">{e.titre}</div>
      <div className="card" style={{ padding: '16px 18px', margin: '18px 0 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 10 }}><span>{d} / {its.length} affaires</span><span style={{ color: 'var(--accent)', fontWeight: 800 }}>{pp} %</span></div>
        <span className="bar"><i style={{ width: `${pp}%` }} /></span>
      </div>
      <div className="grp">Dans la valise</div>
      <div className="list">
        {[...its.filter(x => !x.done), ...its.filter(x => x.done)].map(x => (
          <Ligne key={x.id} fait={x.done} titre={x.texte} gauche={<Ck on={!!x.done} onClick={() => modifierElement(x.id, { done: !x.done })} />}
            ouvrir={async () => { const annuler = await supprimer('elementsEvenement', x.id); toast('Supprimé', annuler) }} />
        ))}
        <Inline placeholder="Ajouter une affaire" ajouter={x => ajouterElement(e.id, 'valises', { texte: x, who: nom })} />
      </div>
      <button type="button" className="addbtn soft press" onClick={() => setListe(true)}><Icone nom="todo" taille={20} /> Utiliser une liste de base</button>
      {enfant && (gens ?? []).filter(p => p.enfant && p.nom !== nom).map(p => (
        <button key={p.nom} type="button" className="addbtn soft press" onClick={async () => { const n = await copierValise(e.id, nom, p.nom); toast(`${n} affaires copiées vers ${p.nom}`) }}>Copier cette liste vers {p.nom}</button>
      ))}
      {liste && <FeuilleListe e={e} pour={nom} fermer={() => setListe(false)} />}
    </Page>
  )
}

function BoutonRetour({ texte }: { texte: string }) {
  const navigate = useNavigate()
  return <button type="button" className="back" onClick={() => navigate(-1)}><Icone nom="left" taille={20} trait={2.2} /> {texte}</button>
}

function FeuilleListe({ e, pour, fermer }: { e: Evenement; pour?: string; fermer: () => void }) {
  return (
    <Feuille fermer={fermer} label="Liste de base">
      <h2>Liste de base</h2>
      <p className="mut" style={{ margin: '-6px 0 12px', color: 'var(--text2)' }}>{pour ? `Pour la valise de ${pour}` : 'Pour toute la famille'}. Les affaires déjà présentes ne sont pas ajoutées deux fois.</p>
      {Object.entries(LISTES_DE_BASE).map(([k, l]) => (
        <button key={k} type="button" className="addbtn soft press" style={{ justifyContent: 'space-between', padding: '0 18px' }}
          onClick={async () => { const n = await importerListe(e.id, k, pour); fermer(); toast(n ? `${n} affaires ajoutées` : 'Tout était déjà dans la liste') }}>
          <span>{l.titre}</span><Icone nom="right" taille={18} />
        </button>
      ))}
    </Feuille>
  )
}

// ─── Ajouter / modifier un élément ───────────────────────────────────────────
function FeuilleEdite({ e, c, edition, debut, occ, fermer }: { e: Evenement; c: ContenuEvenement; edition: Edition; debut: string; occ?: string; fermer: () => void }) {
  if (edition.genre === 'liste') return <FeuilleListe e={e} pour={edition.pour} fermer={fermer} />
  if (edition.genre === 'budget') return <FeuilleBudget e={e} fermer={fermer} />
  if (edition.genre === 'tache') return <FeuilleTache e={e} tache={edition.tache} debut={debut} occ={occ} fermer={fermer} />
  if (edition.genre === 'recettes') return <FeuilleRecettes e={e} c={c} fermer={fermer} />
  if (edition.genre === 'course') return <FeuilleCourse c={c} id={edition.id!} fermer={fermer} />
  return <FeuilleElement e={e} type={edition.type} x={edition.x} occ={occ} fermer={fermer} />
}

function FeuilleBudget({ e, fermer }: { e: Evenement; fermer: () => void }) {
  const [b, setB] = useState(e.budget ? String(e.budget) : '')
  return (
    <Feuille fermer={fermer} label="Budget total">
      <h2>Budget total</h2>
      <form onSubmit={async x => { x.preventDefault(); await evenementService.update(e.id, { budget: +b || 0 }); fermer() }}>
        <input className="fld" type="number" min="0" step="1" inputMode="decimal" value={b} onChange={x => setB(x.target.value)} placeholder="Montant en €" autoFocus />
        <button className="go press">Enregistrer</button>
      </form>
    </Feuille>
  )
}

function FeuilleTache({ e, tache, debut, occ, fermer }: { e: Evenement; tache?: Tache; debut: string; occ?: string; fermer: () => void }) {
  const [texte, setTexte] = useState(tache?.titre ?? '')
  const [date, setDate] = useState(tache?.dateEcheance ? iso(new Date(tache.dateEcheance)) : '')
  const [relatif, setRelatif] = useState<number | undefined>(tache?.echeanceRelative)
  // Série : les « J-n » se comptent depuis l'occurrence ouverte
  const debutEvt = debut
  const choisirRelatif = (n: number | undefined) => { setRelatif(n); if (n !== undefined) setDate(dateRelative(debutEvt, n)) }
  return (
    <Feuille fermer={fermer} label="Préparatifs">
      <h2>{tache ? 'Modifier' : 'Ajouter'} · Préparatifs</h2>
      <form onSubmit={async x => {
        x.preventDefault(); if (!texte.trim()) return
        // Une date choisie à la main retire le « J-n » : la tâche ne suit plus l'événement
        if (tache) await db.taches.update(tache.id, withUpdate<Tache>({ titre: texte.trim(), dateEcheance: date ? new Date(`${date}T00:00:00`) : undefined, echeanceRelative: relatif }))
        else await ajouterTache(e.id, texte, date || undefined, relatif, occ)
        fermer()
      }}>
        <input className="fld" required value={texte} onChange={x => setTexte(x.target.value)} placeholder="Intitulé" autoComplete="off" autoFocus />
        <label className="lbl"><Icone nom="cal" taille={18} />À faire avant l’événement</label>
        <div className="rel" role="radiogroup" aria-label="Échéance avant l’événement">
          {RELATIFS.map(n => (
            <button key={n} type="button" role="radio" aria-checked={relatif === n} className={`press${relatif === n ? ' on' : ''}`} onClick={() => choisirRelatif(relatif === n ? undefined : n)}>{libelleRelatif(n)}</button>
          ))}
        </div>
        <label className="lbl"><Icone nom="cal" taille={18} />{relatif !== undefined ? `Soit le (suit l’événement s’il change de date)` : 'Ou à une date précise'}</label>
        <input className="fld" type="date" value={date} onChange={x => { setDate(x.target.value); setRelatif(undefined) }} />
        <button className="go press">Enregistrer</button>
        {tache && <button type="button" className="danger-link" onClick={async () => { const a = await supprimer('taches', tache.id); fermer(); toast('Supprimé', a) }}>Supprimer</button>}
      </form>
    </Feuille>
  )
}

function FeuilleCourse({ c, id, fermer }: { c: ContenuEvenement; id: string; fermer: () => void }) {
  const it = c.courses.find(x => x.id === id)
  const [texte, setTexte] = useState(it?.libelle ?? '')
  const [qty, setQty] = useState(it?.quantite ? `${it.quantite}${it.unite ? ` ${it.unite}` : ''}` : '')
  const [apartir, setApartir] = useState(it?.activerLe ?? '')
  if (!it) return null
  return (
    <Feuille fermer={fermer} label="Courses">
      <h2>Modifier · Courses</h2>
      <form onSubmit={async x => {
        x.preventDefault()
        const q = separerQuantite(`x ${qty}`).qty?.match(/^(\d+(?:[.,]\d+)?)\s?(.*)$/)
        await CoursesService.updateItem(it.id, { ...(it.produit ? {} : { nom: texte.trim() }), quantite: q ? parseFloat(q[1].replace(',', '.')) : undefined, unite: q?.[2] || undefined })
        // Date d'achat prévue : enregistrée sur l'article seulement, la liste de Cuisine ne change pas
        if ((apartir || undefined) !== it.activerLe) await db.coursesItems.update(it.id, withUpdate<CoursesItem>({ activerLe: apartir || undefined }))
        fermer()
      }}>
        <input className="fld" required value={texte} onChange={x => setTexte(x.target.value)} placeholder="Intitulé" disabled={!!it.produit} />
        <input className="fld" value={qty} onChange={x => setQty(x.target.value)} placeholder="Quantité (ex : 2 L, 500 g)" />
        <label className="lbl"><Icone nom="cal" taille={18} />À acheter à partir du (facultatif)</label>
        <input className="fld" type="date" value={apartir} onChange={x => setApartir(x.target.value)} aria-label="À acheter à partir du" />
        <p className="aide">Un repère pour toi : l’article reste dès maintenant dans ta liste de courses.</p>
        <button className="go press">Enregistrer</button>
        <button type="button" className="danger-link" onClick={async () => { const a = await supprimer('coursesItems', it.id); fermer(); toast('Supprimé', a) }}>Supprimer</button>
      </form>
    </Feuille>
  )
}

function FeuilleElement({ e, type, x, occ, fermer }: { e: Evenement; type: TypeElementEvenement; x?: ElementEvenement; occ?: string; fermer: () => void }) {
  const [d, setD] = useState<Partial<ElementEvenement>>(x ? { ...x } : type === 'programme' ? { date: iso(new Date(e.dateDebut)) } : {})
  const [photoEnCours, setPhotoEnCours] = useState(false)
  const navigate = useNavigate()
  const url = usePhoto(d.photoId, 'couverture')
  const v = (k: keyof ElementEvenement) => (d[k] ?? '') as string
  const set = (k: keyof ElementEvenement, val: unknown) => setD(p => ({ ...p, [k]: val }))
  const champ = (k: string) => {
    switch (k) {
      case 'texte': return <input key={k} className="fld" required value={v('texte')} onChange={y => set('texte', y.target.value)} placeholder="Intitulé" autoComplete="off" autoFocus />
      case 'date': return <div key={k}><label className="lbl"><Icone nom="cal" taille={18} />{type === 'prep' ? 'Préparer le' : 'Jour'}</label><input className="fld" type="date" value={v('date')} onChange={y => set('date', y.target.value)} /></div>
      case 'time': return (
        <div key={k}><label className="lbl"><Icone nom="clock" taille={18} />Heure{type === 'programme' ? ' (début, fin facultative)' : ''}</label>
          {type === 'programme'
            ? <div className="fld2"><input className="fld" type="time" value={v('time')} onChange={y => set('time', y.target.value)} aria-label="Début" /><input className="fld" type="time" value={v('heureFin')} onChange={y => set('heureFin', y.target.value || undefined)} aria-label="Fin" /></div>
            : <input className="fld" type="time" value={v('time')} onChange={y => set('time', y.target.value)} />}
        </div>)
      case 'responsable': return <div key={k}><label className="lbl"><Icone nom="users" taille={18} />Qui s’en occupe</label><input className="fld" value={v('responsable')} onChange={y => set('responsable', y.target.value || undefined)} placeholder="Facultatif" autoComplete="off" /></div>
      case 'note': return <input key={k} className="fld" value={v('note')} onChange={y => set('note', y.target.value)} placeholder="Précision (facultatif)" />
      case 'price': return <input key={k} className="fld" type="number" step="0.01" min="0" inputMode="decimal" value={d.price ?? ''} onChange={y => set('price', y.target.value === '' ? undefined : +y.target.value)} placeholder="Montant en €" />
      case 'nb': return <div key={k}><label className="lbl"><Icone nom="users" taille={18} />Nombre de personnes</label><input className="fld" type="number" min="1" inputMode="numeric" value={d.nb ?? 1} onChange={y => set('nb', +y.target.value || 1)} /></div>
      case 'filtre': return (
        <div key={k}><label className="lbl"><Icone nom="sparkle" taille={18} />Filtre</label>
          <input className="fld" list="filtres-idees" value={v('filtre')} onChange={y => set('filtre', y.target.value || undefined)} placeholder="Déco, gâteau, tenues… (facultatif)" autoComplete="off" />
          <datalist id="filtres-idees">{FILTRES_SUGGERES.map(f => <option key={f} value={f} />)}</datalist>
        </div>)
      case 'link': return <input key={k} className="fld" value={v('link')} onChange={y => set('link', y.target.value)} placeholder="Lien (Vinted, Pinterest…)" inputMode="url" />
      case 'st': return <div key={k}><label className="lbl">Étape</label><select className="fld" value={d.st ?? 0} onChange={y => set('st', +y.target.value)}>{(type === 'invites' ? STI : STP).map((s, i) => <option key={s} value={i}>{s}</option>)}</select></div>
      case 'paid': return <button key={k} type="button" className={`toggle${d.done ? ' on' : ''}`} onClick={() => set('done', !d.done)}><span style={{ fontWeight: 700 }}>Déjà payé</span><span className="sw" /></button>
      case 'photo': return (
        <label key={k} className="addbtn soft press" style={{ margin: '0 0 10px', cursor: 'pointer' }}>
          <Icone nom="camera" taille={20} />{photoEnCours ? ' Préparation…' : d.photoId ? ' Changer la photo' : ' Ajouter une photo'}
          <input type="file" accept="image/*" hidden onChange={async y => {
            const f = y.target.files?.[0]; y.target.value = ''; if (!f) return
            setPhotoEnCours(true); try { set('photoId', await ajouterPhoto(f)) } finally { setPhotoEnCours(false) }
          }} />
        </label>)
    }
    return null
  }
  const CHAMPS: Record<TypeElementEvenement, string[]> = {
    valises: ['texte'], prep: ['texte', 'date', 'st'], invites: ['texte', 'nb', 'st'], idees: d.recetteId ? ['note'] : ['photo', 'texte', 'filtre', 'note', 'link'],
    programme: ['texte', 'date', 'time', 'responsable', 'note'], budget: ['texte', 'price', 'paid'],
  }
  async function enregistrer(y: React.FormEvent) {
    y.preventDefault(); if (!d.texte?.trim()) return
    if (x?.id) await modifierElement(x.id, { ...d, texte: d.texte.trim() })
    else await ajouterElement(e.id, type, { ...d, texte: d.texte })
    fermer()
  }
  return (
    <Feuille fermer={fermer} label={MODULES[type].libelle}>
      <h2>{d.recetteId ? d.texte : `${x?.id ? 'Modifier' : 'Ajouter'} · ${MODULES[type].libelle}`}</h2>
      <form onSubmit={enregistrer}>
        {url && type === 'idees' && <img src={url} alt="" style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 16, marginBottom: 10 }} />}
        {CHAMPS[type].map(champ)}
        {type === 'idees' && d.link && /^https:\/\//.test(d.link) && <a href={d.link} target="_blank" rel="noopener noreferrer" className="link" style={{ marginBottom: 6, color: 'var(--accent)', fontWeight: 700 }}>Ouvrir le lien ›</a>}
        <button className="go press">Enregistrer</button>
        {d.recetteId && <button type="button" className="go soft press" onClick={() => { fermer(); navigate('/cuisine', { state: { openRecette: d.recetteId } }) }}>Voir la recette dans Cuisine</button>}
        {x?.id && type === 'idees' && !d.recetteId && <button type="button" className="go soft press" onClick={async () => { await ideeEnTache(e, x, occ); fermer(); toast('Ajouté aux préparatifs') }}>Transformer en tâche</button>}
        {x?.id && <button type="button" className="danger-link" onClick={async () => { const a = await supprimer('elementsEvenement', x.id); fermer(); toast(d.recetteId ? 'Retirée du menu' : 'Supprimé', a) }}>{d.recetteId ? 'Retirer du menu' : 'Supprimer'}</button>}
      </form>
    </Feuille>
  )
}
