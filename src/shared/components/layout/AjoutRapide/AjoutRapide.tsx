/**
 * FAMILY OS — Ajout rapide (refonte Agenda v2, étape 2)
 *
 * Un seul champ. Pendant la frappe, l'analyseur déduit le type (Événement,
 * Tâche, Achat, Idée), la date, l'heure et la catégorie ; tout se corrige d'un
 * toucher. Depuis un jour précis (panneau du jour, appui long), « Idée » n'est
 * pas proposée : une idée n'a pas de date, elle s'ajoute avec le bouton +.
 *   - Événement : créé avec les modules de sa catégorie.
 *   - Tâche : liste centrale (ou checklist d'un événement, si on le choisit).
 *   - Achat : liste de courses tout de suite ; daté dans le futur, la date est
 *     gardée comme repère (« à acheter à partir du … »).
 *   - Idée : « Dans ma tête », ou les Idées d'un événement.
 * « Annuler » reste proposé 4 secondes (l'élément va alors à la corbeille).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation } from 'react-router-dom'
import { db } from '../../../../core/db/database'
import { newEntity } from '../../../../core/db/helpers'
import { jourISO } from '../../../../core/agenda/agendaItems'
import { analyserSaisie, type TypeSaisie } from '../../../../core/agenda/analyseurSaisie'
import { ajouterAchat, ajouterElement, ajouterTache, creerEvenement, finISO, photoAutomatique, supprimer, supprimerEvenement } from '../../../../core/evenements/ficheEvenement'
import { evenementService } from '../../../../modules/famille/services/evenementService'
import { Feuille, PucesCategories } from '../../../../modules/agenda/Feuilles'
import { F, Icone, cap, toast, usePhoto } from '../../../../modules/agenda/commun'
import { positionCadrage } from '../../../../core/photos/bibliotheque'
import { CATEGORIES_EVENEMENT, styleTeinte } from '../../../utils/categoriesEvenement'
import type { CategorieEvenement, ModuleEvenement, Pensee, Tache } from '../../../types'
import { FeuilleCouverture, type ChoixCouverture } from '../../../../modules/agenda/Couverture'
import { EVENEMENT_AJOUT_RAPIDE, type DetailAjoutRapide } from './ouvrirAjoutRapide'
import '../../../../modules/agenda/agenda.css'

const TYPES: [TypeSaisie, string, string][] = [
  ['evenement', 'cal', 'Événement'], ['tache', 'todo', 'Tâche'], ['idee', 'bulb', 'Idée'], ['achat', 'basket', 'Achat'],
]

interface Etat {
  ctxDate: string
  depuisJour: boolean
  type: TypeSaisie | null
  cat: CategorieEvenement | null
  date: string | null
  heure: string | null
  fin: string
  lieu: string
  evt: string
  /** Couverture choisie à la main ; absente = proposée automatiquement */
  couv?: ChoixCouverture
}

export function AjoutRapide() {
  const [ouvert, setOuvert] = useState(false)
  const [texte, setTexte] = useState('')
  const [plus, setPlus] = useState(false)
  const [catOuvertes, setCatOuvertes] = useState(false)
  const [couvOuverte, setCouvOuverte] = useState(false)
  const [e, setE] = useState<Etat>({ ctxDate: '', depuisJour: false, type: null, cat: null, date: null, heure: null, fin: '', lieu: '', evt: '' })
  const champ = useRef<HTMLInputElement>(null)
  const location = useLocation()
  const aujourdhui = jourISO(new Date())
  const evenements = useLiveQuery(async () => {
    if (!ouvert) return []
    const tous = await db.evenements.filter(x => !x.deletedAt && !x.archive && !x.recurrence).toArray()
    const avenir = tous.filter(x => finISO(x) >= aujourdhui)
    return (avenir.length ? avenir : tous).sort((a, b) => +new Date(a.dateDebut) - +new Date(b.dateDebut))
  }, [aujourdhui, ouvert])

  useEffect(() => {
    const ouvrir = (x: Event) => {
      const d = (x as CustomEvent<DetailAjoutRapide | undefined>).detail
      // Événement prérempli : celui passé, sinon la fiche ouverte (jamais deviné d'après la date)
      const surFiche = location.pathname.match(/\/agenda\/evenement\/([^/?]+)/)?.[1]
      setTexte(''); setPlus(false); setCatOuvertes(false); setCouvOuverte(false)
      setE({ ctxDate: d?.date ?? jourISO(new Date()), depuisJour: !!d?.depuisJour, type: d?.onglet ?? null, cat: null, date: null, heure: d?.heure ?? null, fin: '', lieu: '', evt: d?.evenementId ?? surFiche ?? '' })
      setOuvert(true)
      window.setTimeout(() => champ.current?.focus(), 80)
    }
    window.addEventListener(EVENEMENT_AJOUT_RAPIDE, ouvrir)
    return () => window.removeEventListener(EVENEMENT_AJOUT_RAPIDE, ouvrir)
  }, [location.pathname])

  const a = useMemo(() => analyserSaisie(texte, { date: e.ctxDate || aujourdhui, aujourdhui, depuisJour: e.depuisJour }), [texte, e.ctxDate, e.depuisJour, aujourdhui])
  // Thème photo : la situation devinée de la phrase (« Marché de Noël »), même si la catégorie change ;
  // sinon celui de la catégorie (vide pour Administratif, Rendez-vous, Travail, Santé : l'icône suffit)
  const catAvant: CategorieEvenement = e.cat ?? a.categorie ?? (a.heure ? 'rdv' : 'famille')
  const themePhoto = ['admin', 'sante', 'travail'].includes(catAvant) ? '' : a.theme ?? CATEGORIES_EVENEMENT[catAvant].theme
  const proposee = useLiveQuery(() => (ouvert ? photoAutomatique(themePhoto) : undefined), [ouvert, themePhoto])
  if (!ouvert) return null

  const fermer = () => setOuvert(false)
  const maj = (p: Partial<Etat>) => setE(x => ({ ...x, ...p }))
  const types = TYPES.filter(([k]) => !(e.depuisJour && k === 'idee'))
  const type: TypeSaisie = e.type && !(e.depuisJour && e.type === 'idee') ? e.type : a.type
  const date = e.date ?? a.date
  const heure = e.heure ?? a.heure ?? ''
  const cat: CategorieEvenement = e.cat ?? a.categorie ?? (a.heure ? 'rdv' : 'famille')
  const titre = (a.titre || texte).trim()
  const evtChoisi = (evenements ?? []).find(x => x.id === e.evt)
  const pret = !!texte.trim()

  async function activerModule(id: string, m: ModuleEvenement) {
    const ev = await db.evenements.get(id)
    if (ev && !(ev.modulesActifs ?? []).includes(m)) await evenementService.update(ev.id, { modulesActifs: [...(ev.modulesActifs ?? []), m] })
  }

  async function valider(x: React.FormEvent) {
    x.preventDefault()
    if (!titre) return
    if (type === 'evenement') {
      const couv = e.couv ?? (proposee ? { photoId: proposee } : undefined)
      const id = await creerEvenement({
        titre, categorie: cat, debut: date, fin: e.fin && e.fin > date ? e.fin : undefined, lieu: e.lieu, heure: heure || undefined,
        theme: themePhoto, photoId: couv?.photoId, photoCadrage: couv?.cadrage,
      })
      fermer(); toast('Événement ajouté', () => supprimerEvenement(id).then(() => undefined))
      return
    }
    if (type === 'tache') {
      let id: string
      if (e.evt) { await activerModule(e.evt, 'checklist'); id = await ajouterTache(e.evt, titre, date) }
      else {
        const t = newEntity<Tache>({ titre, statut: 'a_faire', moduleOrigine: 'dashboard', recurrence: false, archive: false, dateEcheance: new Date(`${date}T00:00:00`) })
        await db.taches.add(t); id = t.id
      }
      fermer(); toast('Tâche ajoutée à À faire', () => supprimer('taches', id))
      return
    }
    if (type === 'achat') {
      if (e.evt) await activerModule(e.evt, 'courses')
      const { id, nouveau } = await ajouterAchat(titre, { evenementId: e.evt || undefined, activerLe: date > aujourdhui ? date : undefined })
      fermer()
      if (nouveau) toast(e.evt ? 'Ajouté aux courses de l’événement' : 'Ajouté à la liste de courses', () => supprimer('coursesItems', id))
      else toast('Déjà dans la liste de courses')
      return
    }
    // Idée
    if (e.evt) {
      await activerModule(e.evt, 'idees')
      const id = await ajouterElement(e.evt, 'idees', { texte: titre })
      fermer(); toast('Idée ajoutée à l’événement', () => supprimer('elementsEvenement', id))
    } else {
      const { detecterCategorie } = await import('../../../../modules/pensees')
      const p = newEntity<Pensee>({ contenu: titre, categorie: detecterCategorie(titre), statut: 'active', archive: false })
      await db.pensees.add(p)
      fermer(); toast('Idée notée dans « Dans ma tête »', async () => { await db.pensees.delete(p.id) })
    }
  }

  const c = CATEGORIES_EVENEMENT[cat]
  return (
    <Feuille fermer={fermer} label="Ajouter" className="aj">
      <div className="aj-tete">
        <div><small>Ajouter</small><h2>{type === 'idee' ? 'Une idée' : cap(F.long(date))}</h2></div>
        <button type="button" className="pj-x press" onClick={fermer} aria-label="Fermer"><Icone nom="x" taille={18} trait={2.2} /></button>
      </div>
      <form onSubmit={valider}>
        <input ref={champ} className="fld aj-champ" value={texte} onChange={x => setTexte(x.target.value)} autoComplete="off" enterKeyHint="done"
          placeholder="Qu’est-ce que tu veux ajouter ?" aria-label="Qu’est-ce que tu veux ajouter ?" />

        <div className="aj-types" role="radiogroup" aria-label="Type">
          {types.map(([k, ic, nom]) => (
            <button key={k} type="button" role="radio" aria-checked={type === k} className={`press${type === k ? ' on' : ''}`} onClick={() => maj({ type: k })}>
              {!e.type && pret && a.type === k && <span className="aj-sug">suggéré</span>}
              <Icone nom={ic} taille={18} />{nom}
            </button>
          ))}
        </div>

        {pret && (
          <div className="aj-apercu">
            {type === 'evenement' && <VignetteCouverture photoId={e.couv ? e.couv.photoId : proposee} cadrage={e.couv?.cadrage} teinte={c.teinte} icone={c.icone} ouvrir={() => setCouvOuverte(true)} />}
            {type !== 'idee' && <span className="aj-puce"><Icone nom="cal" taille={15} />{cap(F.short(date))}</span>}
            {heure && (type === 'evenement' || type === 'tache') && <span className="aj-puce"><Icone nom="clock" taille={15} />{heure.replace(':', ' h ').replace(' h 00', ' h')}</span>}
            {type === 'evenement' && (
              <button type="button" className="aj-puce aj-cat press" style={styleTeinte(c.teinte)} onClick={() => setCatOuvertes(!catOuvertes)} aria-expanded={catOuvertes}>
                <Icone nom={c.icone} taille={15} trait={2} />{c.libelle}<Icone nom="right" taille={13} trait={2.4} />
              </button>
            )}
            {type === 'achat' && <span className="aj-puce"><Icone nom="basket" taille={15} />{evtChoisi ? `Courses · ${evtChoisi.titre}` : date > aujourdhui ? `Liste de courses · à partir du ${F.dm(date)}` : 'Liste de courses'}</span>}
            {type === 'idee' && <span className="aj-puce"><Icone nom="bulb" taille={15} />{evtChoisi ? `Idées · ${evtChoisi.titre}` : 'Dans ma tête'}</span>}
            {type === 'tache' && evtChoisi && <span className="aj-puce"><Icone nom="events" taille={15} />{evtChoisi.titre}</span>}
          </div>
        )}
        {couvOuverte && (
          <FeuilleCouverture theme={themePhoto} photoId={e.couv ? e.couv.photoId : proposee} cadrage={e.couv?.cadrage}
            fermer={() => setCouvOuverte(false)} valider={ch => maj({ couv: ch })} />
        )}
        {pret && catOuvertes && type === 'evenement' && <PucesCategories valeur={cat} choisir={k => { maj({ cat: k }); setCatOuvertes(false) }} />}
        {pret && a.raisons.length > 0 && !e.type && <p className="aj-compris">Compris ainsi : {a.raisons.join(', ')}. Tout se corrige d’un toucher.</p>}

        <button type="button" className="aj-plus" onClick={() => setPlus(!plus)} aria-expanded={plus}>
          <Icone nom={plus ? 'left' : 'right'} taille={14} trait={2.4} />{plus ? 'Moins d’options' : 'Plus d’options'}
        </button>
        {plus && (
          <div className="aj-options">
            {type !== 'idee' && (
              <div className="two">
                <div><label className="lbl">Date</label><input className="fld" type="date" value={date} onChange={x => maj({ date: x.target.value || null })} /></div>
                {(type === 'evenement' || type === 'tache')
                  ? <div><label className="lbl">Heure</label><input className="fld" type="time" value={heure} onChange={x => maj({ heure: x.target.value })} /></div>
                  : <div />}
              </div>
            )}
            {type === 'evenement' && (
              <div className="two">
                <div><label className="lbl">Fin (plusieurs jours)</label><input className="fld" type="date" value={e.fin} min={date} onChange={x => maj({ fin: x.target.value })} /></div>
                <div><label className="lbl">Lieu</label><input className="fld" value={e.lieu} onChange={x => maj({ lieu: x.target.value })} /></div>
              </div>
            )}
            {type !== 'evenement' && (
              <>
                <label className="lbl"><Icone nom="events" taille={18} />Pour l’événement</label>
                <select className="fld" value={e.evt} onChange={x => maj({ evt: x.target.value })}>
                  <option value="">{type === 'idee' ? 'Aucun : dans « Dans ma tête »' : type === 'achat' ? 'Aucun : liste de courses' : 'Aucun : liste générale'}</option>
                  {(evenements ?? []).map(x => <option key={x.id} value={x.id}>{x.titre}</option>)}
                </select>
              </>
            )}
          </div>
        )}

        <button className="go press" disabled={!pret}>Ajouter</button>
      </form>
    </Feuille>
  )
}

/** Vignette de la couverture proposée : un toucher ouvre le choix (rien n'est obligatoire). */
function VignetteCouverture({ photoId, cadrage, teinte, icone, ouvrir }: { photoId?: string | null; cadrage?: { x: number; y: number }; teinte: string; icone: string; ouvrir: () => void }) {
  const url = usePhoto(photoId ?? undefined, 'calendrier')
  return (
    <button type="button" className="aj-couv press" style={styleTeinte(teinte)} onClick={ouvrir} aria-label={photoId ? 'Changer la couverture' : 'Ajouter une couverture'}>
      {url ? <img src={url} alt="" style={{ objectPosition: positionCadrage(cadrage, '50% 50%') }} /> : <Icone nom={photoId === null ? 'image' : icone} taille={18} />}
    </button>
  )
}
