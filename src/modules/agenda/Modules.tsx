/** Écrans des modules d'un événement (prototype), et la valise d'une personne. */
import { useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { withUpdate } from '../../core/db/helpers'
import {
  LISTES_DE_BASE, ajouterCourse, ajouterElement, ajouterTache, copierValise, elementsDuType, etapeSuivante, euros,
  ideeEnTache, importerListe, modifierElement, personnes, resume, separerQuantite, supprimer, type ContenuEvenement,
} from '../../core/evenements/ficheEvenement'
import { ajouterPhoto } from '../../core/photos/photosEvenements'
import { TacheService } from '../maison/services/TacheService'
import { CoursesService } from '../cuisine/services/CoursesService'
import { evenementService } from '../famille/services/evenementService'
import { MODULES, TEINTES_AVATARS, styleTeinte } from '../../shared/utils/categoriesEvenement'
import type { ElementEvenement, Evenement, ModuleEvenement, Tache, TypeElementEvenement } from '../../shared/types'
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
  | { genre: 'budget' } | { genre: 'liste'; pour?: string }

export function VueModule() {
  const { id, module } = useParams<{ id: string; module: string }>()
  const e = useLiveQuery(() => (id ? db.evenements.get(id) : undefined), [id])
  const c = useContenu(id)
  const [edition, setEdition] = useState<Edition | null>(null)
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
      return <Ligne key={x.id} fait={fait} titre={x.titre} retard={retard} sous={d ? `${retard ? 'En retard · ' : ''}${F.short(d)}` : undefined}
        gauche={<Ck on={fait} onClick={() => (fait ? TacheService.rouvrir(x.id) : TacheService.completerTache(x.id))} />}
        ouvrir={() => setEdition({ genre: 'tache', tache: x })} />
    }
    corps = <>
      <Entete e={e} m={m} sous={resume(m, c, e)} />
      {late.length > 0 && <><div className="grp red">En retard</div><div className="list">{late.map(row)}</div></>}
      {soon.length > 0 && <><div className="grp">À venir</div><div className="list">{soon.map(row)}</div></>}
      <div className="grp">{nod.length ? 'Sans date' : 'Ajouter'}</div>
      <div className="list">{nod.map(row)}<Inline placeholder="Ajouter une tâche" ajouter={x => ajouterTache(e.id, x)} /></div>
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
    const qte = (x: ContenuEvenement['courses'][number]) => (x.quantite ? `${x.quantite}${x.unite ? ` ${x.unite}` : ''}` : undefined)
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
    corps = <>
      <Entete e={e} m={m} sous="Ton mini-Pinterest pour cet événement" />
      <div className="gal" style={{ marginTop: 18 }}>
        {elementsDuType(c, 'idees').map(x => <CarteIdee key={x.id} x={x} ouvrir={() => setEdition({ genre: 'element', type: 'idees', x })} />)}
        <button type="button" className="gcard press" onClick={() => setEdition({ genre: 'element', type: 'idees' })}>
          <span className="gi" style={{ border: '1.5px dashed var(--border-default)', background: 'transparent' }}>
            <p className="mut" style={{ display: 'grid', justifyItems: 'center', gap: 4 }}><Icone nom="plus" taille={26} />Ajouter une idée</p>
          </span>
        </button>
      </div>
    </>
  } else if (m === 'programme') {
    const it = elementsDuType(c, 'programme'), jours = [...new Set(it.map(x => x.date || ''))].sort()
    corps = <>
      <Entete e={e} m={m} sous="Une frise simple, heure par heure" />
      {jours.length ? jours.map(d => (
        <div key={d || 'x'}>
          <div className="grp">{d ? cap(F.long(d)) : 'Sans date'}</div>
          <div>{it.filter(x => (x.date || '') === d).sort((a, b) => (a.time || '99').localeCompare(b.time || '99')).map(x => (
            <div key={x.id} className="tli"><span className="t">{x.time || '—'}</span><span className="ln" />
              <button type="button" className="c press" onClick={() => setEdition({ genre: 'element', type: 'programme', x })}><b>{x.texte}</b>{x.note && <small>{x.note}</small>}</button>
            </div>
          ))}</div>
        </div>
      )) : <div className="card empty" style={{ marginTop: 18 }}>Ajoute les grands moments : départ, arrivée, repas, cérémonie…</div>}
      <button type="button" className="addbtn press" onClick={() => setEdition({ genre: 'element', type: 'programme' })}><Icone nom="plus" taille={20} trait={2.2} /> Ajouter une étape</button>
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
      {edition && <FeuilleEdite e={e} c={c} edition={edition} fermer={fermer} />}
    </Page>
  )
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
function FeuilleEdite({ e, c, edition, fermer }: { e: Evenement; c: ContenuEvenement; edition: Edition; fermer: () => void }) {
  if (edition.genre === 'liste') return <FeuilleListe e={e} pour={edition.pour} fermer={fermer} />
  if (edition.genre === 'budget') return <FeuilleBudget e={e} fermer={fermer} />
  if (edition.genre === 'tache') return <FeuilleTache e={e} tache={edition.tache} fermer={fermer} />
  if (edition.genre === 'course') return <FeuilleCourse c={c} id={edition.id!} fermer={fermer} />
  return <FeuilleElement e={e} type={edition.type} x={edition.x} fermer={fermer} />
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

function FeuilleTache({ e, tache, fermer }: { e: Evenement; tache?: Tache; fermer: () => void }) {
  const [texte, setTexte] = useState(tache?.titre ?? '')
  const [date, setDate] = useState(tache?.dateEcheance ? iso(new Date(tache.dateEcheance)) : '')
  return (
    <Feuille fermer={fermer} label="Préparatifs">
      <h2>{tache ? 'Modifier' : 'Ajouter'} · Préparatifs</h2>
      <form onSubmit={async x => {
        x.preventDefault(); if (!texte.trim()) return
        if (tache) await db.taches.update(tache.id, withUpdate<Tache>({ titre: texte.trim(), dateEcheance: date ? new Date(`${date}T00:00:00`) : undefined }))
        else await ajouterTache(e.id, texte, date || undefined)
        fermer()
      }}>
        <input className="fld" required value={texte} onChange={x => setTexte(x.target.value)} placeholder="Intitulé" autoComplete="off" autoFocus />
        <label className="lbl"><Icone nom="cal" taille={18} />À faire avant le</label>
        <input className="fld" type="date" value={date} onChange={x => setDate(x.target.value)} />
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
  if (!it) return null
  return (
    <Feuille fermer={fermer} label="Courses">
      <h2>Modifier · Courses</h2>
      <form onSubmit={async x => {
        x.preventDefault()
        const q = separerQuantite(`x ${qty}`).qty?.match(/^(\d+(?:[.,]\d+)?)\s?(.*)$/)
        await CoursesService.updateItem(it.id, { ...(it.produit ? {} : { nom: texte.trim() }), quantite: q ? parseFloat(q[1].replace(',', '.')) : undefined, unite: q?.[2] || undefined })
        fermer()
      }}>
        <input className="fld" required value={texte} onChange={x => setTexte(x.target.value)} placeholder="Intitulé" disabled={!!it.produit} />
        <input className="fld" value={qty} onChange={x => setQty(x.target.value)} placeholder="Quantité (ex : 2 L, 500 g)" />
        <button className="go press">Enregistrer</button>
        <button type="button" className="danger-link" onClick={async () => { const a = await supprimer('coursesItems', it.id); fermer(); toast('Supprimé', a) }}>Supprimer</button>
      </form>
    </Feuille>
  )
}

function FeuilleElement({ e, type, x, fermer }: { e: Evenement; type: TypeElementEvenement; x?: ElementEvenement; fermer: () => void }) {
  const [d, setD] = useState<Partial<ElementEvenement>>(x ? { ...x } : type === 'programme' ? { date: iso(new Date(e.dateDebut)) } : {})
  const [photoEnCours, setPhotoEnCours] = useState(false)
  const url = usePhoto(d.photoId, 'couverture')
  const v = (k: keyof ElementEvenement) => (d[k] ?? '') as string
  const set = (k: keyof ElementEvenement, val: unknown) => setD(p => ({ ...p, [k]: val }))
  const champ = (k: string) => {
    switch (k) {
      case 'texte': return <input key={k} className="fld" required value={v('texte')} onChange={y => set('texte', y.target.value)} placeholder="Intitulé" autoComplete="off" autoFocus />
      case 'date': return <div key={k}><label className="lbl"><Icone nom="cal" taille={18} />{type === 'prep' ? 'Préparer le' : 'Jour'}</label><input className="fld" type="date" value={v('date')} onChange={y => set('date', y.target.value)} /></div>
      case 'time': return <div key={k}><label className="lbl"><Icone nom="clock" taille={18} />Heure</label><input className="fld" type="time" value={v('time')} onChange={y => set('time', y.target.value)} /></div>
      case 'note': return <input key={k} className="fld" value={v('note')} onChange={y => set('note', y.target.value)} placeholder="Précision (facultatif)" />
      case 'price': return <input key={k} className="fld" type="number" step="0.01" min="0" inputMode="decimal" value={d.price ?? ''} onChange={y => set('price', y.target.value === '' ? undefined : +y.target.value)} placeholder="Montant en €" />
      case 'nb': return <div key={k}><label className="lbl"><Icone nom="users" taille={18} />Nombre de personnes</label><input className="fld" type="number" min="1" inputMode="numeric" value={d.nb ?? 1} onChange={y => set('nb', +y.target.value || 1)} /></div>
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
    valises: ['texte'], prep: ['texte', 'date', 'st'], invites: ['texte', 'nb', 'st'], idees: ['photo', 'texte', 'note', 'link'],
    programme: ['texte', 'note', 'date', 'time'], budget: ['texte', 'price', 'paid'],
  }
  async function enregistrer(y: React.FormEvent) {
    y.preventDefault(); if (!d.texte?.trim()) return
    if (x) await modifierElement(x.id, { ...d, texte: d.texte.trim() })
    else await ajouterElement(e.id, type, { ...d, texte: d.texte })
    fermer()
  }
  return (
    <Feuille fermer={fermer} label={MODULES[type].libelle}>
      <h2>{x ? 'Modifier' : 'Ajouter'} · {MODULES[type].libelle}</h2>
      <form onSubmit={enregistrer}>
        {url && type === 'idees' && <img src={url} alt="" style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 16, marginBottom: 10 }} />}
        {CHAMPS[type].map(champ)}
        {type === 'idees' && d.link && /^https:\/\//.test(d.link) && <a href={d.link} target="_blank" rel="noopener noreferrer" className="link" style={{ marginBottom: 6, color: 'var(--accent)', fontWeight: 700 }}>Ouvrir le lien ›</a>}
        <button className="go press">Enregistrer</button>
        {x && type === 'idees' && <button type="button" className="go soft press" onClick={async () => { await ideeEnTache(e, x); fermer(); toast('Ajouté à la checklist') }}>Transformer en tâche</button>}
        {x && <button type="button" className="danger-link" onClick={async () => { const a = await supprimer('elementsEvenement', x.id); fermer(); toast('Supprimé', a) }}>Supprimer</button>}
      </form>
    </Feuille>
  )
}
