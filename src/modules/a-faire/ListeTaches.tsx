/**
 * Liste centrale des tâches (option A de la spec), hors Ménage.
 * Cocher passe par TacheService, le service propriétaire des tâches.
 */
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/database'
import { newEntity } from '../../core/db/helpers'
import { TacheService } from '../maison/services/TacheService'
import { jourISO } from '../../core/agenda/agendaItems'
import type { Tache } from '../../shared/types'

type Groupe = 'retard' | 'aujourdhui' | 'avenir' | 'sansdate'
const TITRES: Record<Groupe, string> = {
  retard: 'En retard', aujourdhui: "Aujourd'hui", avenir: 'À venir', sansdate: 'Sans date',
}

export function groupeTache(t: Pick<Tache, 'dateEcheance'>, aujourdhui: string): Groupe {
  if (!t.dateEcheance) return 'sansdate'
  const j = jourISO(new Date(t.dateEcheance))
  return j < aujourdhui ? 'retard' : j === aujourdhui ? 'aujourdhui' : 'avenir'
}

function dateCourte(d: Date): string {
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function ListeTaches() {
  const [titre, setTitre] = useState('')
  const [voirFaites, setVoirFaites] = useState(false)
  const taches = useLiveQuery(() => db.taches
    .filter(t => !t.deletedAt && !t.archive && t.moduleOrigine !== 'maison' && !t.parentTache)
    .toArray(), [])

  const aujourdhui = jourISO(new Date())
  const { groupes, faites } = useMemo(() => {
    const g: Record<Groupe, Tache[]> = { retard: [], aujourdhui: [], avenir: [], sansdate: [] }
    const f: Tache[] = []
    const ilYa7Jours = Date.now() - 7 * 86400000
    for (const t of taches ?? []) {
      if (t.statut === 'fait') { if (t.completeeLe && +new Date(t.completeeLe) > ilYa7Jours) f.push(t); continue }
      g[groupeTache(t, aujourdhui)].push(t)
    }
    for (const liste of Object.values(g)) {
      liste.sort((a, b) => (a.dateEcheance ? +new Date(a.dateEcheance) : Infinity) - (b.dateEcheance ? +new Date(b.dateEcheance) : Infinity)
        || +new Date(a.createdAt) - +new Date(b.createdAt))
    }
    return { groupes: g, faites: f.sort((a, b) => +new Date(b.completeeLe!) - +new Date(a.completeeLe!)) }
  }, [taches, aujourdhui])

  async function ajouter() {
    const t = titre.trim()
    if (!t) return
    await db.taches.add(newEntity<Tache>({ titre: t, statut: 'a_faire', moduleOrigine: 'dashboard', recurrence: false, archive: false }))
    setTitre('')
  }

  if (!taches) return null
  const rien = Object.values(groupes).every(l => l.length === 0)

  return (
    <div className="taches">
      <form className="taches__ajout" onSubmit={e => { e.preventDefault(); ajouter() }}>
        <input className="taches__champ" value={titre} onChange={e => setTitre(e.target.value)}
          placeholder="Ajouter une tâche" aria-label="Nouvelle tâche" enterKeyHint="done" />
        {titre.trim() && <button type="submit" className="taches__valider">Ajouter</button>}
      </form>

      {rien && <p className="taches__vide">Rien à faire pour l'instant.</p>}

      {(Object.keys(TITRES) as Groupe[]).filter(g => groupes[g].length).map(g => (
        <section key={g} className="taches__groupe">
          <h2 className={`taches__titre${g === 'retard' ? ' taches__titre--retard' : ''}`}>{TITRES[g]}</h2>
          <ul className="taches__liste">
            {groupes[g].map(t => <LigneTache key={t.id} tache={t} />)}
          </ul>
        </section>
      ))}

      {faites.length > 0 && (
        <section className="taches__groupe">
          <button type="button" className="taches__bascule" onClick={() => setVoirFaites(v => !v)} aria-expanded={voirFaites}>
            {voirFaites ? 'Masquer' : 'Voir'} les tâches faites cette semaine ({faites.length})
          </button>
          {voirFaites && <ul className="taches__liste">{faites.map(t => <LigneTache key={t.id} tache={t} />)}</ul>}
        </section>
      )}
    </div>
  )
}

function LigneTache({ tache }: { tache: Tache }) {
  const fait = tache.statut === 'fait'
  return (
    <li className={`tache${fait ? ' tache--faite' : ''}`}>
      <button type="button" className="tache__case" role="checkbox" aria-checked={fait}
        aria-label={fait ? `Rouvrir « ${tache.titre} »` : `Marquer « ${tache.titre} » comme faite`}
        onClick={() => (fait ? TacheService.rouvrir(tache.id) : TacheService.completerTache(tache.id))}>
        {fait && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
        )}
      </button>
      <span className="tache__texte">
        <span className="tache__titre">{tache.titre}</span>
        {tache.dateEcheance && <span className="tache__date">{dateCourte(new Date(tache.dateEcheance))}{tache.heureRappel ? ` · ${tache.heureRappel}` : ''}</span>}
      </span>
    </li>
  )
}
