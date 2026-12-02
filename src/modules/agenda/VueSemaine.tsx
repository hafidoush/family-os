/** Vue semaine : les 7 jours en liste verticale (jamais 7 colonnes). */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ajouterJours, itemsDuJour, jourISO } from '../../core/agenda/agendaItems'
import { LigneTacheAgenda, NOMS_REPAS, PastilleEvenement, cheminFiche } from './LignesAgenda'
import { libelleJour, useAgenda } from './useAgenda'

function lirePreference(cle: string): boolean {
  try { return localStorage.getItem(cle) === 'oui' } catch { return false }
}
function ecrirePreference(cle: string, v: boolean) {
  try { localStorage.setItem(cle, v ? 'oui' : 'non') } catch { /* ignoré */ }
}

export function VueSemaine({ lundi, changerSemaine }: { lundi: string; changerSemaine: (delta: number) => void }) {
  const navigate = useNavigate()
  const dimanche = ajouterJours(lundi, 6)
  const items = useAgenda(lundi, dimanche)
  const [repas, setRepas] = useState(() => lirePreference('agenda.semaine.repas'))
  const aujourdhui = jourISO(new Date())
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i))

  return (
    <section className="semaine">
      <div className="mois__entete">
        <button type="button" className="agenda__fleche" aria-label="Semaine précédente" onClick={() => changerSemaine(-1)}>‹</button>
        <h2 className="mois__titre semaine__titre">
          {libelleJour(lundi, { day: 'numeric', month: 'short' })} – {libelleJour(dimanche, { day: 'numeric', month: 'short' })}
        </h2>
        <button type="button" className="agenda__fleche" aria-label="Semaine suivante" onClick={() => changerSemaine(1)}>›</button>
      </div>
      <button type="button" className={`semaine__option${repas ? ' semaine__option--active' : ''}`} aria-pressed={repas}
        onClick={() => { setRepas(!repas); ecrirePreference('agenda.semaine.repas', !repas) }}>
        {repas ? 'Repas affichés' : 'Afficher les repas'}
      </button>

      <ol className="semaine__jours">
        {jours.map(jour => {
          const duJour = items ? itemsDuJour(items, jour) : []
          const evenements = duJour.filter(i => i.source === 'evenement' && !i.discret)
          const discrets = duJour.filter(i => i.discret)
          const taches = duJour.filter(i => i.source === 'tache')
          const repasDuJour = repas ? duJour.filter(i => i.source === 'repas' && (i.repas === 'dejeuner' || i.repas === 'diner')) : []
          const vide = !evenements.length && !taches.length && !repasDuJour.length
          return (
            <li key={jour} className={`jour-semaine${jour === aujourdhui ? ' jour-semaine--aujourdhui' : ''}`}>
              <button type="button" className="jour-semaine__entete" onClick={() => navigate(`/agenda/jour/${jour}`)}>
                <span className="jour-semaine__nom">{libelleJour(jour, { weekday: 'long', day: 'numeric' })}</span>
                {discrets.length > 0 && <span className="jour-semaine__discret">{discrets.map(d => d.titre).join(' · ')}</span>}
              </button>
              {evenements.length > 0 && <div className="jour-semaine__evenements">{evenements.map(e => <PastilleEvenement key={e.cle} item={e} ouvrir={() => navigate(cheminFiche(e))} />)}</div>}
              {taches.length > 0 && <ul className="jour-semaine__taches">{taches.map(t => <LigneTacheAgenda key={t.cle} item={t} />)}</ul>}
              {repasDuJour.map(r => <p key={r.cle} className="jour-semaine__repas">{NOMS_REPAS[r.repas!]} · {r.titre}</p>)}
              {vide && <p className="jour-semaine__libre">Libre</p>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
