/**
 * Page du jour : bande de la semaine, événements (grande carte pour le premier),
 * tâches du jour dans une seule carte, repas, activité le mercredi et pendant les
 * vacances. Un bloc sans information n'est pas affiché.
 * (La trame « Ma semaine » prendra place ici plus tard, entre les événements et les tâches.)
 */
import { useNavigate, useParams } from 'react-router-dom'
import { ajouterJours, itemsDuJour, jourISO } from '../../core/agenda/agendaItems'
import { getInfoJour } from '../../shared/utils/calendrierScolaire'
import { ouvrirAjoutRapide } from '../../shared/components/layout/AjoutRapide/ouvrirAjoutRapide'
import { LigneTacheAgenda, NOMS_REPAS, PastilleEvenement, cheminFiche } from './LignesAgenda'
import { PhotoEvenement } from './PhotoEvenement'
import { JOURS_COURTS, libelleJour, lundiDe, useAgenda } from './useAgenda'

const ORDRE_REPAS = ['petit_dejeuner', 'dejeuner', 'collation', 'diner']

export function PageJour() {
  const { date } = useParams<{ date: string }>()
  const navigate = useNavigate()
  const jour = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : jourISO(new Date())
  const lundi = lundiDe(jour)
  const items = useAgenda(lundi, ajouterJours(lundi, 6))
  const aujourdhui = jourISO(new Date())
  const duJour = items ? itemsDuJour(items, jour) : []

  const evenements = duJour.filter(i => i.source === 'evenement' && !i.discret)
  const discrets = duJour.filter(i => i.discret)
  const taches = duJour.filter(i => i.source === 'tache')
  const repas = duJour.filter(i => i.source === 'repas').sort((a, b) => ORDRE_REPAS.indexOf(a.repas!) - ORDRE_REPAS.indexOf(b.repas!))
  const [a, m, j] = jour.split('-').map(Number)
  const info = getInfoJour(new Date(a, m - 1, j))
  const jourActivite = info.vacances || new Date(a, m - 1, j).getDay() === 3
  const activites = jourActivite ? duJour.filter(i => i.source === 'activite') : []
  const [principal, ...autres] = evenements

  return (
    <div className="page-jour">
      <header className="page-jour__entete">
        <button type="button" className="agenda__retour" onClick={() => navigate('/agenda')} aria-label="Retour à l'Agenda">‹ Agenda</button>
        <h1 className="page-jour__titre">{libelleJour(jour)}</h1>
        {discrets.length > 0 && <p className="page-jour__discret">{discrets.map(d => d.titre).join(' · ')}</p>}
      </header>

      <nav className="bande-semaine" aria-label="Jours de la semaine">
        {Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i)).map((d, i) => {
          const aEvenement = items ? itemsDuJour(items, d).some(x => x.source === 'evenement' && !x.discret) : false
          return (
            <button key={d} type="button" onClick={() => navigate(`/agenda/jour/${d}`, { replace: true })}
              className={`bande-semaine__jour${d === jour ? ' bande-semaine__jour--actif' : ''}${d === aujourdhui ? ' bande-semaine__jour--aujourdhui' : ''}`}
              aria-current={d === jour ? 'date' : undefined} aria-label={libelleJour(d)}>
              <span className="bande-semaine__lettre">{JOURS_COURTS[i]}</span>
              <span className="bande-semaine__numero">{Number(d.slice(8))}</span>
              <span className={`bande-semaine__point${aEvenement ? ' bande-semaine__point--visible' : ''}`} />
            </button>
          )
        })}
      </nav>

      {principal && (
        <button type="button" className="evt-principal" onClick={() => navigate(cheminFiche(principal))}>
          {principal.categorie && <PhotoEvenement className="evt-principal__photo" photoId={principal.photoId} categorie={principal.categorie} taille="couverture" tailleIcone={40} />}
          <div className="evt-principal__texte">
            <h2 className="evt-principal__titre">{principal.titre}</h2>
            <p className="evt-principal__details">
              {[principal.heure, principal.lieu].filter(Boolean).join(' · ') || 'Toute la journée'}
            </p>
          </div>
        </button>
      )}
      {autres.length > 0 && <div className="page-jour__autres">{autres.map(e => <PastilleEvenement key={e.cle} item={e} ouvrir={() => navigate(cheminFiche(e))} />)}</div>}

      {taches.length > 0 && (
        <section className="bloc-jour">
          <h2 className="bloc-jour__titre">Tâches</h2>
          <ul className="bloc-jour__liste">{taches.map(t => <LigneTacheAgenda key={t.cle} item={t} />)}</ul>
        </section>
      )}

      {repas.length > 0 && (
        <section className="bloc-jour">
          <h2 className="bloc-jour__titre">Repas</h2>
          {repas.map(r => <p key={r.cle} className="bloc-jour__ligne"><span>{NOMS_REPAS[r.repas!]}</span>{r.titre}</p>)}
        </section>
      )}

      {activites.length > 0 && (
        <section className="bloc-jour">
          <h2 className="bloc-jour__titre">Activité</h2>
          {activites.map(x => <p key={x.cle} className="bloc-jour__ligne"><span>{x.heure ?? ''}</span>{x.titre}</p>)}
        </section>
      )}

      {items && !evenements.length && !taches.length && !repas.length && !activites.length && (
        <p className="agenda__vide">Rien de prévu ce jour-là.</p>
      )}

      <button type="button" className="page-jour__ajouter" onClick={() => ouvrirAjoutRapide({ date: jour })}>Ajouter à ce jour</button>
    </div>
  )
}
