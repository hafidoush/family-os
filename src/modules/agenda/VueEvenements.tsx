/** Vue Événements : les prochains événements, mois par mois. */
import { useNavigate } from 'react-router-dom'
import { ajouterJours, jourISO, type ItemAgenda } from '../../core/agenda/agendaItems'
import { PhotoEvenement } from './PhotoEvenement'
import { cheminFiche } from './LignesAgenda'
import { MOIS, libelleJour, useAgenda } from './useAgenda'

function dansNJours(jour: string, aujourdhui: string): string {
  const [a, m, j] = jour.split('-').map(Number), [a2, m2, j2] = aujourdhui.split('-').map(Number)
  const n = Math.round((new Date(a, m - 1, j).getTime() - new Date(a2, m2 - 1, j2).getTime()) / 86400000)
  return n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `Dans ${n} jours`
}

export function VueEvenements() {
  const navigate = useNavigate()
  const aujourdhui = jourISO(new Date())
  const items = useAgenda(aujourdhui, ajouterJours(aujourdhui, 365))
  const evenements = (items ?? []).filter(i => i.source === 'evenement' && !i.discret)

  const parMois = new Map<string, ItemAgenda[]>()
  for (const e of evenements) {
    const cle = e.date.slice(0, 7)
    parMois.set(cle, [...(parMois.get(cle) ?? []), e])
  }

  if (items && !evenements.length) return <p className="agenda__vide">Aucun événement dans les douze prochains mois.</p>
  return (
    <div className="evenements">
      {[...parMois].map(([cle, liste]) => (
        <section key={cle} className="evenements__mois">
          <h2 className="evenements__titre">{MOIS[Number(cle.slice(5)) - 1]} {cle.slice(0, 4)}</h2>
          <ul className="evenements__liste">
            {liste.map(e => (
              <li key={e.cle}>
                <button type="button" className="carte-evt" onClick={() => navigate(cheminFiche(e))}>
                  {e.categorie && <PhotoEvenement className="carte-evt__visuel" photoId={e.photoId} categorie={e.categorie} taille="calendrier" tailleIcone={20} />}
                  <span className="carte-evt__texte">
                    <span className="carte-evt__titre">{e.titre}</span>
                    <span className="carte-evt__quand">
                      {libelleJour(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}{e.heure ? ` · ${e.heure}` : ''}
                    </span>
                  </span>
                  <span className="carte-evt__dans">{dansNJours(e.date, aujourdhui)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
