/** Fiche événement (prototype) : couverture photo, préparatifs, modules, notes. */
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { occurrences } from '../../core/agenda/agendaItems'
import { finISO, modulesDe, progression, resume } from '../../core/evenements/ficheEvenement'
import { evenementService } from '../famille/services/evenementService'
import { CATEGORIES_EVENEMENT, CATEGORIES_LEGERES, MODULES, categorieEvenement, positionPhoto, styleTeinte } from '../../shared/utils/categoriesEvenement'
import { F, Icone, Page, add, cap, dd, iso, plage, tIso, toast, useContenu, usePhoto } from './commun'
import { FeuilleCouverture } from './Couverture'
import { FeuilleEdition, FeuilleModules } from './Feuilles'

function Anneau({ p }: { p: number }) {
  const r = 26, c = 2 * Math.PI * r
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--surface2)" strokeWidth="7" />
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={c.toFixed(1)} strokeDashoffset={(c * (1 - p / 100)).toFixed(1)} transform="rotate(-90 34 34)" style={{ transition: 'stroke-dashoffset 350ms' }} />
      {p >= 100 && <path d="M25 34.5l6 6 12-13" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

export function FicheEvenement() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const e = useLiveQuery(() => (id ? db.evenements.get(id) : undefined), [id])
  const contenu = useContenu(id)
  const [feuille, setFeuille] = useState<'edition' | 'modules' | null>(null)
  const [couverture, setCouverture] = useState(false)
  const url = usePhoto(e?.photoId, 'couverture')
  const [notes, setNotes] = useState<string | null>(null)

  if (e === undefined) return null
  if (!e || e.deletedAt) return <Page><div className="card empty" style={{ marginTop: 24 }}>Cet événement est dans la corbeille (Paramètres › Données).</div></Page>

  const t = tIso()
  const cat = categorieEvenement(e), c = CATEGORIES_EVENEMENT[cat]
  // Occurrence affichée : celle demandée, sinon la prochaine (les anniversaires reviennent chaque année)
  const duree = dd(finISO(e), iso(new Date(e.dateDebut)))
  const demande = params.get('date')
  const debut = demande && /^\d{4}-\d{2}-\d{2}$/.test(demande) ? demande : (occurrences(e, t, add(t, 400))[0] ?? iso(new Date(e.dateDebut)))
  const fin = add(debut, duree)
  const modules = modulesDe(e)
  const p = contenu ? progression(contenu, modules) : { faits: 0, total: 0, pourcent: 0 }
  const n = dd(debut, t)
  const heure = e.journeeEntiere ? undefined : (e.heureDebut ?? `${String(new Date(e.dateDebut).getHours()).padStart(2, '0')}:${String(new Date(e.dateDebut).getMinutes()).padStart(2, '0')}`)
  const leger = CATEGORIES_LEGERES.includes(cat) && !modules.length


  return (
    <Page>
      <div className="cover" style={styleTeinte(c.teinte)}>
        {url ? <img src={url} alt="" style={{ objectPosition: positionPhoto(e) }} />
          : <button type="button" className="addphoto press" onClick={() => setCouverture(true)}><Icone nom="camera" taille={20} /> Ajouter une photo</button>}
        <button type="button" className="gbtn l press" onClick={() => navigate(-1)} aria-label="Retour"><Icone nom="left" taille={22} trait={2.2} /></button>
        <button type="button" className="gbtn r1 press" onClick={() => setFeuille('edition')} aria-label="Modifier"><Icone nom="pencil" taille={20} /></button>
        {url && <button type="button" className="gbtn r2 press" onClick={() => setCouverture(true)} aria-label="Changer la couverture"><Icone nom="camera" taille={20} /></button>}
      </div>
      {couverture && (
        <FeuilleCouverture theme={e.theme ?? c.theme} photoId={e.photoId} cadrage={e.photoCadrage} fermer={() => setCouverture(false)}
          valider={async ch => {
            await evenementService.update(e.id, { photoId: ch.photoId, photoCadrage: ch.cadrage ?? null })
            toast(ch.photoId ? 'Couverture mise à jour' : 'Couverture retirée')
          }} />
      )}

      <div style={{ marginTop: 18 }}>
        <span style={{ color: styleTeinte(c.teinte).color, fontWeight: 800, fontSize: 13 }}>{c.libelle}</span>
        <h1 className="etitle">{e.titre}</h1>
        <div className="meta"><Icone nom="cal" taille={18} /> {debut === fin ? cap(F.full(debut)) : plage(debut, fin)}{heure ? ` · ${heure}` : ''}</div>
        {e.lieu && <div className="meta"><Icone nom="pin" taille={18} /> {e.lieu}</div>}
      </div>

      {!leger && (
        <div className="prog card">
          <div>
            <div className="mut" style={{ fontWeight: 700, fontSize: 14 }}>Préparatifs</div>
            <div className="pc">{p.pourcent} %</div>
            <div className="mut">{p.faits} élément{p.faits > 1 ? 's' : ''} sur {p.total}</div>
          </div>
          <Anneau p={p.pourcent} />
          <div className="foot"><Icone nom="clock" taille={18} /> {fin < t ? 'Terminé' : n <= 0 ? 'C’est en cours' : `Encore ${n} jour${n > 1 ? 's' : ''}`}</div>
        </div>
      )}

      <div className="sec">
        <h2>Organiser l'événement</h2>
        <button type="button" className="link" onClick={() => setFeuille('modules')}>Gérer</button>
      </div>
      <div className="mods">
        {modules.map(m => {
          const t2 = MODULES[m]
          return (
            <button key={m} type="button" className="mod card press" onClick={() => navigate(`/agenda/evenement/${e.id}/${m}?date=${debut}`)}>
              <span className="mi" style={styleTeinte(t2.teinte)}><Icone nom={t2.icone} taille={22} /></span>
              <span><b>{t2.libelle}</b><small>{contenu ? resume(m, contenu, e) : ''}</small></span>
            </button>
          )
        })}
        <button type="button" className="mod card press" onClick={() => setFeuille('modules')} style={{ border: '1.5px dashed var(--border-default)', boxShadow: 'none', background: 'transparent' }}>
          <span className="mi" style={{ background: 'var(--surface2)' }}><Icone nom="plus" taille={22} /></span>
          <span><b>Ajouter</b><small>Un autre module</small></span>
        </button>
      </div>

      <div className="sec"><h2>Notes</h2></div>
      <textarea className="notes" placeholder="Adresse, horaires, codes, idées…" value={notes ?? (e.notes === 'demo' ? '' : e.notes ?? '')}
        onChange={x => setNotes(x.target.value)}
        onBlur={async () => { if (notes !== null && notes !== (e.notes ?? '')) await evenementService.update(e.id, { notes }) }} />

      {feuille === 'edition' && <FeuilleEdition e={e} fermer={() => setFeuille(null)} apresSuppression={() => navigate('/agenda', { replace: true })} />}
      {feuille === 'modules' && <FeuilleModules e={e} contenu={contenu} fermer={() => setFeuille(null)} />}
    </Page>
  )
}
