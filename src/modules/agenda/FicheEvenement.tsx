/**
 * FAMILY OS — Fiche événement à deux niveaux (phase 3)
 *   Rendez-vous léger : titre, date, heure, lieu, participants. Pas de photo,
 *   pas de progression, pas de module.
 *   Événement complet : couverture photo (titre sous la photo), compte à rebours,
 *   prochaine action, progression, modules actifs, « + Ajouter un module ».
 * Checklist et Courses lisent et écrivent dans la liste centrale de tâches et la
 * vraie liste de courses : rien n'est copié.
 */
import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { ajouterJours, jourISO, occurrences, titreOccurrence } from '../../core/agenda/agendaItems'
import {
  MODULES_EVENEMENT, activerModule, ajouterCourseEvenement, ajouterTacheChecklist, estComplet,
  modulesAffiches, modulesAjoutables, prochaineAction, progression, retirerModule, supprimerEvenement,
} from '../../core/evenements/ficheEvenement'
import { ajouterPhoto } from '../../core/photos/photosEvenements'
import { TacheService } from '../maison/services/TacheService'
import { CoursesService } from '../cuisine/services/CoursesService'
import { evenementService } from '../famille/services/evenementService'
import { ConfirmModal } from '../../shared/components/ui/ConfirmModal/ConfirmModal'
import { CATEGORIES_EVENEMENT, categorieEvenement } from '../../shared/utils/categoriesEvenement'
import type { CategorieEvenement, Evenement, ModuleEvenement } from '../../shared/types'
import { PhotoEvenement } from './PhotoEvenement'
import { libelleJour } from './useAgenda'

function compteARebours(jour: string, aujourdhui: string): string {
  const [a, m, j] = jour.split('-').map(Number), [a2, m2, j2] = aujourdhui.split('-').map(Number)
  const n = Math.round((new Date(a, m - 1, j).getTime() - new Date(a2, m2 - 1, j2).getTime()) / 86400000)
  if (n === 0) return "C'est aujourd'hui"
  if (n === 1) return 'Demain'
  if (n > 1) return `Dans ${n} jours`
  return n === -1 ? 'Hier' : `Il y a ${-n} jours`
}

export function FicheEvenement() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const evt = useLiveQuery(() => (id ? db.evenements.get(id) : undefined), [id])
  const [edition, setEdition] = useState(false)
  const [confirmer, setConfirmer] = useState(false)

  if (evt === undefined) return null
  if (!evt || evt.deletedAt) {
    return (
      <div className="fiche">
        <button type="button" className="agenda__retour fiche__retour" onClick={() => navigate('/agenda')}>‹ Agenda</button>
        <p className="agenda__vide">Cet événement n'existe plus. S'il vient d'être supprimé, il est dans la corbeille (Paramètres › Données).</p>
      </div>
    )
  }

  const aujourdhui = jourISO(new Date())
  const demande = params.get('date')
  // Date de l'occurrence affichée : celle demandée, sinon la prochaine (ou la date de l'événement)
  const jour = demande && /^\d{4}-\d{2}-\d{2}$/.test(demande)
    ? demande
    : occurrences(evt, aujourdhui, ajouterJours(aujourdhui, 400))[0] ?? jourISO(new Date(evt.dateDebut))
  const titre = titreOccurrence(evt, jour)
  const complet = estComplet(evt)
  const categorie = categorieEvenement(evt)

  return (
    <div className="fiche">
      <button type="button" className="agenda__retour fiche__retour" onClick={() => navigate(-1)}>‹ Retour</button>

      {complet ? (
        <>
          <div className="fiche__couverture">
            <PhotoEvenement className="fiche__photo" photoId={evt.photoId} categorie={categorie} taille="couverture" tailleIcone={48} />
            <BoutonPhoto evenement={evt} />
          </div>
          <header className="fiche__entete">
            <p className="fiche__categorie">{CATEGORIES_EVENEMENT[categorie].libelle}</p>
            <h1 className="fiche__titre">{titre}</h1>
            <p className="fiche__quand">
              {libelleJour(jour)}{!evt.journeeEntiere && evt.heureDebut ? ` · ${evt.heureDebut}` : ''}{evt.lieu ? ` · ${evt.lieu}` : ''}
            </p>
            <p className="fiche__rebours">{compteARebours(jour, aujourdhui)}</p>
          </header>
          <Suivi evenement={evt} />
        </>
      ) : (
        <header className="fiche__entete fiche__entete--leger">
          <p className="fiche__categorie">Rendez-vous</p>
          <h1 className="fiche__titre">{titre}</h1>
          <p className="fiche__quand">{libelleJour(jour)}{evt.heureDebut && !evt.journeeEntiere ? ` · ${evt.heureDebut}` : ' · toute la journée'}</p>
          {evt.lieu && <p className="fiche__ligne">{evt.lieu}</p>}
          <Participants ids={evt.personnesAssociees ?? []} />
          <p className="fiche__rebours">{compteARebours(jour, aujourdhui)}</p>
        </header>
      )}

      <AjoutModule evenement={evt} />

      <div className="fiche__actions">
        <button type="button" className="fiche__bouton" onClick={() => setEdition(true)}>Modifier</button>
        <button type="button" className="fiche__bouton fiche__bouton--discret" onClick={() => setConfirmer(true)}>Supprimer</button>
      </div>

      {edition && <EditionEvenement evenement={evt} fermer={() => setEdition(false)} />}
      <ConfirmModal open={confirmer} danger title="Supprimer cet événement ?"
        message="Il va dans la corbeille pendant 30 jours, avec ses tâches et ses courses pas encore achetées. Tu pourras le restaurer depuis Paramètres › Données."
        confirmLabel="Mettre à la corbeille" onCancel={() => setConfirmer(false)}
        onConfirm={async () => { setConfirmer(false); await supprimerEvenement(evt.id); navigate('/agenda', { replace: true }) }} />
    </div>
  )
}

function Participants({ ids }: { ids: string[] }) {
  const membres = useLiveQuery(() => db.membres.bulkGet(ids), [ids.join(',')])
  const noms = (membres ?? []).filter(Boolean).map(m => m!.prenom)
  return noms.length ? <p className="fiche__ligne">Avec {noms.join(', ')}</p> : null
}

function BoutonPhoto({ evenement }: { evenement: Evenement }) {
  const entree = useRef<HTMLInputElement>(null)
  const [enCours, setEnCours] = useState(false)
  return (
    <>
      <button type="button" className="fiche__bouton-photo" disabled={enCours} onClick={() => entree.current?.click()}>
        {enCours ? 'Préparation…' : evenement.photoId ? 'Changer la photo' : 'Ajouter une photo'}
      </button>
      <input ref={entree} type="file" accept="image/*" hidden onChange={async e => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        setEnCours(true)
        try { await evenementService.update(evenement.id, { photoId: await ajouterPhoto(f) }) } finally { setEnCours(false) }
      }} />
    </>
  )
}

// ─── Suivi : prochaine action, progression, modules ──────────────────────────

function Suivi({ evenement }: { evenement: Evenement }) {
  const taches = useLiveQuery(() => db.taches.filter(t => t.evenementAssocie === evenement.id && !t.archive && !t.deletedAt).toArray(), [evenement.id])
  const courses = useLiveQuery(async () => {
    const items = await db.coursesItems.where('evenementId').equals(evenement.id).filter(i => !i.deletedAt && !i.archive).toArray()
    const produits = await db.produits.bulkGet(items.map(i => i.produit).filter(Boolean))
    const noms = new Map(produits.filter(Boolean).map(p => [p!.id, p!.nom]))
    return items.map(i => ({ ...i, libelle: i.nom || noms.get(i.produit) || 'Article' }))
  }, [evenement.id])
  if (!taches || !courses) return null

  const modules = modulesAffiches(evenement)
  const { faits, total } = progression(taches, courses)
  const action = prochaineAction(taches, courses.map(c => ({ nom: c.libelle, coche: c.coche })))

  return (
    <>
      {total > 0 && (
        <section className="fiche__suivi">
          {action && <p className="fiche__action"><span>Prochaine action</span>{action}</p>}
          <div className="fiche__progression" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={faits}
            aria-label={`${faits} sur ${total} fait${faits > 1 ? 's' : ''}`}>
            <span style={{ width: `${Math.round((faits / total) * 100)}%` }} />
          </div>
          <p className="fiche__compte">{faits} sur {total}</p>
        </section>
      )}

      {modules.includes('checklist') && (
        <section className="fiche-module">
          <EnteteModule evenement={evenement} module="checklist" />
          <ul className="fiche-module__liste">
            {taches.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)).map(t => (
              <LigneCochable key={t.id} titre={t.titre} fait={t.statut === 'fait'}
                basculer={() => (t.statut === 'fait' ? TacheService.rouvrir(t.id) : TacheService.completerTache(t.id))} />
            ))}
          </ul>
          <AjoutLigne placeholder="Ajouter une tâche" ajouter={titre => ajouterTacheChecklist(evenement.id, titre)} />
        </section>
      )}

      {modules.includes('courses') && (
        <section className="fiche-module">
          <EnteteModule evenement={evenement} module="courses" />
          <ul className="fiche-module__liste">
            {courses.map(c => (
              <LigneCochable key={c.id} titre={c.libelle} fait={c.coche} basculer={() => CoursesService.toggleCoche(c.id)} />
            ))}
          </ul>
          <AjoutLigne placeholder="Ajouter un article" ajouter={nom => ajouterCourseEvenement(evenement.id, nom)} />
          <p className="fiche-module__note">Ces articles sont aussi dans ta liste de courses.</p>
        </section>
      )}
    </>
  )
}

function EnteteModule({ evenement, module }: { evenement: Evenement; module: ModuleEvenement }) {
  const [confirmer, setConfirmer] = useState(false)
  return (
    <div className="fiche-module__entete">
      <h2 className="fiche-module__titre">{MODULES_EVENEMENT[module].nom}</h2>
      <button type="button" className="fiche-module__retirer" onClick={() => setConfirmer(true)}>Retirer</button>
      <ConfirmModal open={confirmer} title={`Retirer « ${MODULES_EVENEMENT[module].nom} » de la fiche ?`}
        message="Le module disparaît de la fiche, mais rien n'est supprimé : les tâches et les courses restent dans tes listes."
        confirmLabel="Retirer" onCancel={() => setConfirmer(false)}
        onConfirm={async () => { setConfirmer(false); await retirerModule(evenement, module) }} />
    </div>
  )
}

function LigneCochable({ titre, fait, basculer }: { titre: string; fait: boolean; basculer: () => void }) {
  return (
    <li className={`ligne-tache${fait ? ' ligne-tache--faite' : ''}`}>
      <button type="button" className="ligne-tache__case" role="checkbox" aria-checked={fait}
        aria-label={fait ? `Décocher « ${titre} »` : `Cocher « ${titre} »`} onClick={basculer}>
        {fait && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>}
      </button>
      <span className="ligne-tache__titre">{titre}</span>
    </li>
  )
}

function AjoutLigne({ placeholder, ajouter }: { placeholder: string; ajouter: (texte: string) => Promise<unknown> }) {
  const [texte, setTexte] = useState('')
  return (
    <form className="fiche-module__ajout" onSubmit={async e => { e.preventDefault(); if (texte.trim()) { await ajouter(texte); setTexte('') } }}>
      <input className="fiche-module__champ" value={texte} onChange={e => setTexte(e.target.value)} placeholder={placeholder} aria-label={placeholder} enterKeyHint="done" />
      {texte.trim() && <button type="submit" className="fiche-module__valider">Ajouter</button>}
    </form>
  )
}

function AjoutModule({ evenement }: { evenement: Evenement }) {
  const [ouvert, setOuvert] = useState(false)
  const possibles = modulesAjoutables(evenement)
  if (!possibles.length) return null
  return (
    <div className="fiche__ajout-module">
      {!ouvert ? (
        <button type="button" className="fiche__bouton fiche__bouton--pointille" onClick={() => setOuvert(true)}>+ Ajouter un module</button>
      ) : (
        <div className="fiche__modules-possibles">
          {possibles.map(m => (
            <button key={m} type="button" className="fiche__bouton" onClick={async () => { await activerModule(evenement, m); setOuvert(false) }}>
              {MODULES_EVENEMENT[m].nom}
            </button>
          ))}
          <button type="button" className="fiche__bouton fiche__bouton--discret" onClick={() => setOuvert(false)}>Annuler</button>
        </div>
      )}
    </div>
  )
}

// ─── Modifier ────────────────────────────────────────────────────────────────

function EditionEvenement({ evenement, fermer }: { evenement: Evenement; fermer: () => void }) {
  const debut = new Date(evenement.dateDebut)
  const [titre, setTitre] = useState(evenement.titre)
  const [date, setDate] = useState(jourISO(debut))
  const [heure, setHeure] = useState(evenement.journeeEntiere ? '' : (evenement.heureDebut ?? `${String(debut.getHours()).padStart(2, '0')}:${String(debut.getMinutes()).padStart(2, '0')}`))
  const [lieu, setLieu] = useState(evenement.lieu ?? '')
  const [categorie, setCategorie] = useState<CategorieEvenement>(categorieEvenement(evenement))
  const [participants, setParticipants] = useState<string[]>(evenement.personnesAssociees ?? [])
  const membres = useLiveQuery(() => db.membres.filter(m => m.actif && !m.deletedAt).toArray(), [])

  async function enregistrer() {
    await evenementService.update(evenement.id, {
      titre: titre.trim() || evenement.titre,
      dateDebut: `${date}T${heure || '00:00'}`, journeeEntiere: !heure,
      lieu: lieu.trim() || undefined, categorie, personnesAssociees: participants,
    })
    fermer()
  }

  return (
    <>
      <div className="ajout-rapide__voile" onClick={fermer} />
      <div className="ajout-rapide" role="dialog" aria-modal="true" aria-label="Modifier l'événement">
        <div className="ajout-rapide__poignee" aria-hidden="true" />
        <form onSubmit={e => { e.preventDefault(); enregistrer() }}>
          <input className="ajout-rapide__champ" value={titre} onChange={e => setTitre(e.target.value)} aria-label="Titre" />
          <div className="ajout-rapide__ligne">
            <input type="date" className="ajout-rapide__petit" value={date} onChange={e => setDate(e.target.value)} aria-label="Date" />
            <input type="time" className="ajout-rapide__petit" value={heure} onChange={e => setHeure(e.target.value)} aria-label="Heure (facultative)" />
          </div>
          <div className="ajout-rapide__ligne">
            <input className="ajout-rapide__petit ajout-rapide__petit--large" value={lieu} onChange={e => setLieu(e.target.value)} placeholder="Lieu (facultatif)" aria-label="Lieu" />
          </div>
          {!!membres?.length && (
            <div className="ajout-rapide__puces" aria-label="Participants">
              {membres.map(m => {
                const actif = participants.includes(m.id)
                return <button key={m.id} type="button" aria-pressed={actif} className={`ajout-rapide__puce${actif ? ' ajout-rapide__puce--active' : ''}`}
                  onClick={() => setParticipants(p => actif ? p.filter(x => x !== m.id) : [...p, m.id])}>{m.prenom}</button>
              })}
            </div>
          )}
          <div className="ajout-rapide__puces" aria-label="Catégorie">
            {(Object.keys(CATEGORIES_EVENEMENT) as CategorieEvenement[]).map(c => (
              <button key={c} type="button" aria-pressed={categorie === c} className={`ajout-rapide__puce${categorie === c ? ' ajout-rapide__puce--active' : ''}`}
                onClick={() => setCategorie(c)}>{CATEGORIES_EVENEMENT[c].libelle}</button>
            ))}
          </div>
          {evenement.recurrence && <p className="fiche-module__note">Cet événement revient chaque année : la modification vaut pour toutes les années.</p>}
          <div className="ajout-rapide__actions">
            <button type="button" className="ajout-rapide__secondaire" onClick={fermer}>Annuler</button>
            <button type="submit" className="ajout-rapide__principal">Enregistrer</button>
          </div>
        </form>
      </div>
    </>
  )
}
