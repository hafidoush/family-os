/**
 * FAMILY OS — Ajout rapide (bouton +), au design du prototype « Notre vie de famille ».
 * Trois onglets : Tâche, Événement, Idée. La date est préremplie avec le jour
 * consulté, l'événement avec la fiche ouverte.
 *   - Tâche : liste centrale ; « Pour l'événement » est facultatif.
 *   - Idée : dans « Dans ma tête » (comme « Décharge tes pensées »), ou dans les
 *     Idées d'un événement si un événement est choisi.
 *   - Événement : créé avec les modules de sa catégorie, puis sa fiche s'ouvre.
 * « Annuler » reste proposé 4 secondes (l'élément va alors à la corbeille).
 */
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation, useNavigate } from 'react-router-dom'
import { db } from '../../../../core/db/database'
import { newEntity } from '../../../../core/db/helpers'
import { jourISO } from '../../../../core/agenda/agendaItems'
import { ajouterElement, ajouterTache, creerEvenement, finISO, supprimer } from '../../../../core/evenements/ficheEvenement'
import { evenementService } from '../../../../modules/famille/services/evenementService'
import { Feuille, PucesCategories } from '../../../../modules/agenda/Feuilles'
import { Icone, toast } from '../../../../modules/agenda/commun'
import type { CategorieEvenement, Pensee, Tache } from '../../../types'
import { EVENEMENT_AJOUT_RAPIDE, type DetailAjoutRapide } from './ouvrirAjoutRapide'
import '../../../../modules/agenda/agenda.css'

type Onglet = 'tache' | 'evenement' | 'idee'

export function AjoutRapide() {
  const [ouvert, setOuvert] = useState(false)
  const [onglet, setOnglet] = useState<Onglet>('tache')
  const [texte, setTexte] = useState('')
  const [date, setDate] = useState('')
  const [fin, setFin] = useState('')
  const [lieu, setLieu] = useState('')
  const [cat, setCat] = useState<CategorieEvenement>('famille')
  const [evt, setEvt] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const aujourdhui = jourISO(new Date())
  const evenements = useLiveQuery(async () => {
    const tous = await db.evenements.filter(e => !e.deletedAt && !e.archive && !e.recurrence).toArray()
    const avenir = tous.filter(e => finISO(e) >= aujourdhui)
    return (avenir.length ? avenir : tous).sort((a, b) => +new Date(a.dateDebut) - +new Date(b.dateDebut))
  }, [aujourdhui, ouvert])

  useEffect(() => {
    const ouvrir = async (x: Event) => {
      const d = (x as CustomEvent<DetailAjoutRapide | undefined>).detail
      // Événement prérempli : celui passé, sinon la fiche ouverte, sinon un événement de ce jour
      const surFiche = location.pathname.match(/\/agenda\/evenement\/([^/?]+)/)?.[1]
      let ev = d?.evenementId ?? surFiche ?? ''
      if (!ev && d?.date) {
        const duJour = await db.evenements.filter(e => !e.deletedAt && !e.recurrence && jourISO(new Date(e.dateDebut)) <= d.date! && finISO(e) >= d.date!).first()
        ev = duJour?.id ?? ''
      }
      setTexte(''); setFin(''); setLieu(''); setCat('famille')
      setDate(d?.date ?? ''); setEvt(ev); setOnglet(d?.onglet ?? 'tache'); setOuvert(true)
    }
    window.addEventListener(EVENEMENT_AJOUT_RAPIDE, ouvrir)
    return () => window.removeEventListener(EVENEMENT_AJOUT_RAPIDE, ouvrir)
  }, [location.pathname])

  if (!ouvert) return null
  const fermer = () => setOuvert(false)

  async function valider(x: React.FormEvent) {
    x.preventDefault()
    const t = texte.trim()
    if (!t) return
    if (onglet === 'evenement') {
      const debut = date || aujourdhui
      const id = await creerEvenement({ titre: t, categorie: cat, debut, fin: fin && fin >= debut ? fin : undefined, lieu })
      fermer(); navigate(`/agenda/evenement/${id}`); toast('Événement créé')
      return
    }
    if (onglet === 'tache') {
      let id: string
      if (evt) {
        const e = await db.evenements.get(evt)
        if (e && !(e.modulesActifs ?? []).includes('checklist')) await evenementService.update(e.id, { modulesActifs: [...(e.modulesActifs ?? []), 'checklist'] })
        id = await ajouterTache(evt, t, date || undefined)
      } else {
        const tache = newEntity<Tache>({ titre: t, statut: 'a_faire', moduleOrigine: 'dashboard', recurrence: false, archive: false,
          ...(date ? { dateEcheance: new Date(`${date}T00:00:00`) } : {}) })
        await db.taches.add(tache); id = tache.id
      }
      fermer(); toast('Tâche ajoutée', () => supprimer('taches', id))
      return
    }
    // Idée
    if (evt) {
      const e = await db.evenements.get(evt)
      if (e && !(e.modulesActifs ?? []).includes('idees')) await evenementService.update(e.id, { modulesActifs: [...(e.modulesActifs ?? []), 'idees'] })
      const id = await ajouterElement(evt, 'idees', { texte: t })
      fermer(); toast('Idée ajoutée', () => supprimer('elementsEvenement', id))
    } else {
      const { detecterCategorie } = await import('../../../../modules/pensees')
      const p = newEntity<Pensee>({ contenu: t, categorie: detecterCategorie(t), statut: 'active', archive: false })
      await db.pensees.add(p)
      fermer(); toast('Idée notée dans « Dans ma tête »', async () => { await db.pensees.delete(p.id) })
    }
  }

  return (
    <Feuille fermer={fermer} label="Ajouter">
      <h2>Ajouter</h2>
      <div className="tabs3">
        {([['tache', 'todo', 'Tâche'], ['evenement', 'cal', 'Événement'], ['idee', 'bulb', 'Idée']] as const).map(([k, ic, nom]) => (
          <button key={k} type="button" className={`press${onglet === k ? ' on' : ''}`} onClick={() => setOnglet(k)}><Icone nom={ic} taille={22} />{nom}</button>
        ))}
      </div>
      {onglet === 'evenement' ? (
        <form onSubmit={valider}>
          <input className="fld" required value={texte} onChange={x => setTexte(x.target.value)} placeholder="Ex : Anniversaire des jumeaux" autoComplete="off" autoFocus />
          <PucesCategories valeur={cat} choisir={setCat} />
          <div className="two">
            <div><label className="lbl">Début</label><input className="fld" type="date" required value={date || aujourdhui} onChange={x => setDate(x.target.value)} /></div>
            <div><label className="lbl">Fin</label><input className="fld" type="date" value={fin} onChange={x => setFin(x.target.value)} /></div>
          </div>
          <input className="fld" value={lieu} onChange={x => setLieu(x.target.value)} placeholder="Lieu (facultatif)" />
          <button className="go press">Créer l'événement</button>
        </form>
      ) : (
        <form onSubmit={valider}>
          <input className="fld" required value={texte} onChange={x => setTexte(x.target.value)} autoComplete="off" autoFocus
            placeholder={onglet === 'idee' ? 'Ex : arche de ballons verts' : 'Que dois-tu faire ?'} />
          {onglet === 'tache' && <>
            <label className="lbl"><Icone nom="cal" taille={18} />Date</label>
            <input className="fld" type="date" value={date} onChange={x => setDate(x.target.value)} />
          </>}
          <label className="lbl"><Icone nom="events" taille={18} />Pour l'événement</label>
          <select className="fld" value={evt} onChange={x => setEvt(x.target.value)}>
            <option value="">{onglet === 'idee' ? 'Aucun : dans « Dans ma tête »' : 'Aucun : liste générale'}</option>
            {(evenements ?? []).map(e => <option key={e.id} value={e.id}>{e.titre}</option>)}
          </select>
          <button className="go press">{onglet === 'idee' ? 'Ajouter l’idée' : 'Ajouter la tâche'}</button>
        </form>
      )}
    </Feuille>
  )
}
