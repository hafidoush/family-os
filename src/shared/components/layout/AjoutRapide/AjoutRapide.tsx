/**
 * FAMILY OS — Ajout rapide (bouton +, phase 2)
 * Une fenêtre qui monte du bas : Tâche, Événement (rendez-vous léger) ou Idée.
 * La date est préremplie avec le jour consulté. Après l'ajout, « Annuler »
 * reste proposé 4 secondes (l'élément va alors à la corbeille).
 * Chaque élément est enregistré dans son module propriétaire.
 */
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../../../core/db/database'
import { newEntity, softDeleteFields, withUpdate } from '../../../../core/db/helpers'
import { jourISO, ajouterJours } from '../../../../core/agenda/agendaItems'
import { evenementService } from '../../../../modules/famille/services/evenementService'
import { CATEGORIES_EVENEMENT } from '../../../utils/categoriesEvenement'
import type { CategorieEvenement, Evenement, Pensee, Tache } from '../../../types'
import { EVENEMENT_AJOUT_RAPIDE, type DetailAjoutRapide } from './ouvrirAjoutRapide'
import './AjoutRapide.css'

type Genre = 'tache' | 'evenement' | 'idee'
const GENRES: { cle: Genre; nom: string }[] = [
  { cle: 'tache', nom: 'Tâche' }, { cle: 'evenement', nom: 'Événement' }, { cle: 'idee', nom: 'Idée' },
]
const TYPE_PAR_CATEGORIE: Partial<Record<CategorieEvenement, Evenement['type']>> = { rdv: 'rendez_vous', anniversaire: 'anniversaire' }

interface Annulable { texte: string; table: 'taches' | 'evenements' | 'pensees'; id: string }

export function AjoutRapide() {
  const [ouvert, setOuvert] = useState(false)
  const [genre, setGenre] = useState<Genre>('tache')
  const [titre, setTitre] = useState('')
  const [date, setDate] = useState<string>('')
  const [heure, setHeure] = useState('')
  const [lieu, setLieu] = useState('')
  const [categorie, setCategorie] = useState<CategorieEvenement>('rdv')
  const [participants, setParticipants] = useState<string[]>([])
  const [annulable, setAnnulable] = useState<Annulable | null>(null)
  const champ = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const minuterie = useRef<number>()
  const membres = useLiveQuery(() => db.membres.filter(m => m.actif && !m.deletedAt).toArray(), [])

  useEffect(() => {
    const ouvrir = (e: Event) => {
      const d = (e as CustomEvent<DetailAjoutRapide | undefined>).detail
      setTitre(''); setHeure(''); setLieu(''); setParticipants([]); setCategorie('rdv')
      setDate(d?.date ?? '')
      setOuvert(true)
    }
    window.addEventListener(EVENEMENT_AJOUT_RAPIDE, ouvrir)
    return () => window.removeEventListener(EVENEMENT_AJOUT_RAPIDE, ouvrir)
  }, [])
  useEffect(() => { if (ouvert) setTimeout(() => champ.current?.focus(), 80) }, [ouvert, genre])
  useEffect(() => {
    if (!ouvert) return
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false) }
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [ouvert])

  const aujourdhui = jourISO(new Date())
  const pret = titre.trim().length > 0 && (genre !== 'evenement' || !!date)

  async function enregistrer() {
    if (!pret) return
    const t = titre.trim()
    let a: Annulable
    if (genre === 'tache') {
      const tache = newEntity<Tache>({
        titre: t, statut: 'a_faire', moduleOrigine: 'dashboard', recurrence: false, archive: false,
        ...(date ? { dateEcheance: new Date(`${date}T00:00:00`) } : {}),
      })
      await db.taches.add(tache)
      a = { texte: 'Tâche ajoutée', table: 'taches', id: tache.id }
    } else if (genre === 'evenement') {
      const id = await evenementService.create({
        titre: t, type: TYPE_PAR_CATEGORIE[categorie] ?? 'evenement', categorie,
        dateDebut: `${date}T${heure || '00:00'}`, journeeEntiere: !heure, lieu: lieu.trim() || undefined,
        recurrence: false, personnesAssociees: participants, contexteMedical: false,
      })
      a = { texte: 'Événement ajouté', table: 'evenements', id }
    } else {
      // Même classement que « Décharge tes pensées » (chargé seulement ici, pour garder l'app légère)
      const { detecterCategorie } = await import('../../../../modules/pensees')
      const pensee = newEntity<Pensee>({ contenu: t, categorie: detecterCategorie(t), statut: 'active', archive: false })
      await db.pensees.add(pensee)
      a = { texte: 'Idée notée dans « Dans ma tête »', table: 'pensees', id: pensee.id }
    }
    setOuvert(false)
    setAnnulable(a)
    window.clearTimeout(minuterie.current)
    minuterie.current = window.setTimeout(() => setAnnulable(null), 4000)
  }

  async function annuler() {
    if (!annulable) return
    window.clearTimeout(minuterie.current)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (db[annulable.table] as any).update(annulable.id, withUpdate(softDeleteFields()))
    setAnnulable(null)
  }

  return (
    <>
      {ouvert && <div className="ajout-rapide__voile" onClick={() => setOuvert(false)} />}
      {ouvert && (
        <div className="ajout-rapide" role="dialog" aria-modal="true" aria-label="Ajouter">
          <div className="ajout-rapide__poignee" aria-hidden="true" />
          <div className="ajout-rapide__genres" role="tablist">
            {GENRES.map(g => (
              <button key={g.cle} type="button" role="tab" aria-selected={genre === g.cle}
                className={`ajout-rapide__genre${genre === g.cle ? ' ajout-rapide__genre--actif' : ''}`} onClick={() => setGenre(g.cle)}>{g.nom}</button>
            ))}
          </div>

          <form onSubmit={e => { e.preventDefault(); enregistrer() }}>
            {genre === 'idee' ? (
              <textarea ref={champ} className="ajout-rapide__champ ajout-rapide__champ--long" value={titre} onChange={e => setTitre(e.target.value)}
                placeholder="Ce qui te passe par la tête" aria-label="Idée" rows={3} />
            ) : (
              <input ref={champ} className="ajout-rapide__champ" value={titre} onChange={e => setTitre(e.target.value)}
                placeholder={genre === 'tache' ? 'Que faut-il faire ?' : 'Titre du rendez-vous ou de l’événement'}
                aria-label="Titre" enterKeyHint="done" />
            )}

            {genre !== 'idee' && (
              <div className="ajout-rapide__dates">
                {genre === 'tache' && (
                  <button type="button" className={`ajout-rapide__puce${!date ? ' ajout-rapide__puce--active' : ''}`} onClick={() => setDate('')}>Sans date</button>
                )}
                <button type="button" className={`ajout-rapide__puce${date === aujourdhui ? ' ajout-rapide__puce--active' : ''}`} onClick={() => setDate(aujourdhui)}>Aujourd'hui</button>
                <button type="button" className={`ajout-rapide__puce${date === ajouterJours(aujourdhui, 1) ? ' ajout-rapide__puce--active' : ''}`} onClick={() => setDate(ajouterJours(aujourdhui, 1))}>Demain</button>
                <input type="date" className="ajout-rapide__date" value={date} onChange={e => setDate(e.target.value)} aria-label="Date" />
              </div>
            )}

            {genre === 'evenement' && (
              <>
                <div className="ajout-rapide__ligne">
                  <input type="time" className="ajout-rapide__petit" value={heure} onChange={e => setHeure(e.target.value)} aria-label="Heure (facultative)" />
                  <input className="ajout-rapide__petit ajout-rapide__petit--large" value={lieu} onChange={e => setLieu(e.target.value)} placeholder="Lieu (facultatif)" aria-label="Lieu" />
                </div>
                {!!membres?.length && (
                  <div className="ajout-rapide__puces" aria-label="Participants">
                    {membres.map(m => {
                      const actif = participants.includes(m.id)
                      return (
                        <button key={m.id} type="button" aria-pressed={actif} className={`ajout-rapide__puce${actif ? ' ajout-rapide__puce--active' : ''}`}
                          onClick={() => setParticipants(p => actif ? p.filter(x => x !== m.id) : [...p, m.id])}>{m.prenom}</button>
                      )
                    })}
                  </div>
                )}
                <div className="ajout-rapide__puces" aria-label="Catégorie">
                  {(Object.keys(CATEGORIES_EVENEMENT) as CategorieEvenement[]).map(c => (
                    <button key={c} type="button" aria-pressed={categorie === c} className={`ajout-rapide__puce${categorie === c ? ' ajout-rapide__puce--active' : ''}`}
                      onClick={() => setCategorie(c)}>{CATEGORIES_EVENEMENT[c].libelle}</button>
                  ))}
                </div>
              </>
            )}

            <div className="ajout-rapide__actions">
              <button type="button" className="ajout-rapide__secondaire" onClick={() => setOuvert(false)}>Fermer</button>
              <button type="submit" className="ajout-rapide__principal" disabled={!pret}>Ajouter</button>
            </div>
          </form>
        </div>
      )}

      {annulable && (
        <div className="ajout-rapide__annuler" role="status">
          <span>{annulable.texte}</span>
          <button type="button" onClick={annuler}>Annuler</button>
        </div>
      )}
    </>
  )
}
