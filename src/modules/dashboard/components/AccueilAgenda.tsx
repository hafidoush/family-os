/**
 * FAMILY OS — Blocs de l'accueil reliés à l'Agenda (phase 2)
 * Remplacent la grille « Au programme aujourd'hui ». Règle : un bloc sans
 * information utile aujourd'hui ne s'affiche pas (pas de carte vide, pas de « 0/0 »).
 *   4. La semaine en un coup d'œil  5. Prochain événement
 *   6. À ne pas oublier (3 tâches)  7. Activité du jour (mercredi et vacances)
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../../core/db/database'
import { ajouterJours, getAgendaItems, itemsDuJour, jourISO } from '../../../core/agenda/agendaItems'
import { getInfoJour } from '../../../shared/utils/calendrierScolaire'
import { TacheService } from '../../maison/services/TacheService'
import { Thumb } from '../../agenda/commun'
import { useModeleDuJour, useMaintenant } from '../../agenda/Frise'
import { blocEnCours, heureAffichee, minutes } from '../../../core/maSemaine/modeles'
import { ProchainePriereAccueil } from '../../../shared/components/Prieres/Prieres'
import './AccueilAgenda.css'

/** « Maintenant : Travail jusqu'à 11 h 45 · Ensuite : Midi avec eux ». Toucher ouvre la page du jour. */
function LigneMaintenant({ aujourdhui }: { aujourdhui: string }) {
  const navigate = useNavigate()
  const { modele } = useModeleDuJour(aujourdhui)
  const m = useMaintenant(true)
  if (!modele) return null
  const b = modele.blocs
  const en = blocEnCours(b, m)
  const ensuite = b.find(x => minutes(x.debut) > m)
  if (!en && !ensuite) return null
  return (
    <button type="button" className="accueil-maintenant" onClick={() => navigate(`/agenda/jour/${aujourdhui}`)}>
      {en && <span><b>Maintenant :</b> {en.titre}{en.fin ? ` jusqu'à ${heureAffichee(en.fin)}` : ''}</span>}
      {en && ensuite && <span aria-hidden="true"> · </span>}
      {ensuite && <span><b>Ensuite :</b> {ensuite.titre}</span>}
    </button>
  )
}

const LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

function dansNJours(n: number): string {
  return n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `Dans ${n} jours`
}

export function AccueilAgenda() {
  const navigate = useNavigate()
  const aujourdhui = jourISO(new Date())
  const semaine = useLiveQuery(() => getAgendaItems(aujourdhui, ajouterJours(aujourdhui, 6)), [aujourdhui])
  const prochain = useLiveQuery(async () => {
    const items = await getAgendaItems(aujourdhui, ajouterJours(aujourdhui, 90))
    const evt = items.find(i => i.source === 'evenement' && !i.discret && !(i.sourceId ?? '').startsWith('sortie-mercredi-'))
    if (!evt?.sourceId) return null
    const preparatifs = await db.taches
      .filter(t => t.evenementAssocie === evt.sourceId && !t.deletedAt && !t.archive && t.statut !== 'fait').count()
    return { evt, preparatifs }
  }, [aujourdhui])
  const aNePasOublier = useLiveQuery(() => db.taches
    .filter(t => !t.deletedAt && !t.archive && t.statut !== 'fait' && t.moduleOrigine !== 'maison' && !t.parentTache
      && !!t.dateEcheance && jourISO(new Date(t.dateEcheance)) <= aujourdhui)
    .toArray()
    .then(l => l.sort((a, b) => +new Date(a.dateEcheance!) - +new Date(b.dateEcheance!)).slice(0, 3)), [aujourdhui])

  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(aujourdhui, i))
  const info = getInfoJour(new Date())
  const jourActivite = info.vacances || new Date().getDay() === 3
  const activites = jourActivite && semaine ? itemsDuJour(semaine, aujourdhui).filter(i => i.source === 'activite' && !i.fait) : []

  return (
    <div className="accueil-agenda">
      {/* 3. Maintenant · Ensuite (« Ma semaine ») */}
      <LigneMaintenant aujourdhui={aujourdhui} />
      {/* Prochaine prière : toujours visible, même si le bloc suivant est autre chose */}
      <ProchainePriereAccueil ouvrir={() => navigate(`/agenda/jour/${aujourdhui}`)} />

      {/* 4. La semaine en un coup d'œil */}
      {semaine && (
        <section className="accueil-semaine" aria-label="La semaine">
          {jours.map(j => {
            const [a, m, d] = j.split('-').map(Number)
            const evt = itemsDuJour(semaine, j).find(i => i.source === 'evenement' && !i.discret && !(i.sourceId ?? '').startsWith('sortie-mercredi-'))
            return (
              <button key={j} type="button" className={`accueil-semaine__jour${j === aujourdhui ? ' accueil-semaine__jour--aujourdhui' : ''}`}
                onClick={() => navigate(`/agenda/jour/${j}`)} aria-label={`${new Date(a, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${evt ? ` : ${evt.titre}` : ''}`}>
                <span className="accueil-semaine__lettre">{LETTRES[new Date(a, m - 1, d).getDay()]}</span>
                <span className="accueil-semaine__numero">{d}</span>
                <span className="accueil-semaine__cadre">
                  {evt?.categorie && <Thumb className="accueil-semaine__visuel" o={{ categorie: evt.categorie, photoId: evt.photoId, photoFocus: evt.photoFocus }} taille={14} />}
                </span>
              </button>
            )
          })}
        </section>
      )}

      {/* 5. Prochain événement */}
      {prochain && (
        <button type="button" className="accueil-carte accueil-prochain" onClick={() => navigate(`/agenda/evenement/${prochain.evt.sourceId}?date=${prochain.evt.date}`)}>
          {prochain.evt.categorie && <Thumb className="accueil-prochain__visuel" o={{ categorie: prochain.evt.categorie, photoId: prochain.evt.photoId, photoFocus: prochain.evt.photoFocus }} taille={22} />}
          <span className="accueil-prochain__texte">
            <span className="accueil-carte__etiquette">Prochain événement</span>
            <span className="accueil-prochain__titre">{prochain.evt.titre}</span>
            <span className="accueil-prochain__quand">
              {dansNJours(Math.round((+new Date(`${prochain.evt.date}T00:00:00`) - +new Date(`${aujourdhui}T00:00:00`)) / 86400000))}
              {prochain.preparatifs > 0 && ` · ${prochain.preparatifs} préparatif${prochain.preparatifs > 1 ? 's' : ''} restant${prochain.preparatifs > 1 ? 's' : ''}`}
            </span>
          </span>
        </button>
      )}

      {/* 6. À ne pas oublier */}
      {!!aNePasOublier?.length && (
        <section className="accueil-carte">
          <div className="accueil-carte__entete">
            <h2 className="accueil-carte__etiquette">À ne pas oublier</h2>
            <button type="button" className="accueil-carte__lien" onClick={() => navigate('/a-faire')}>Tout voir</button>
          </div>
          <ul className="accueil-taches">
            {aNePasOublier.map(t => {
              const retard = jourISO(new Date(t.dateEcheance!)) < aujourdhui
              return (
                <li key={t.id} className="accueil-tache">
                  <button type="button" className="accueil-tache__case" role="checkbox" aria-checked={false}
                    aria-label={`Marquer « ${t.titre} » comme faite`} onClick={() => TacheService.completerTache(t.id)} />
                  <span className="accueil-tache__titre">{t.titre}</span>
                  {retard && <span className="accueil-tache__retard">En retard</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* 7. Activité du jour : le mercredi et pendant les vacances */}
      {activites.length > 0 && (
        <button type="button" className="accueil-carte accueil-activite" onClick={() => navigate('/activites-du-jour')}>
          <span className="accueil-carte__etiquette">Activité du jour</span>
          <span className="accueil-activite__titre">{activites.map(a => a.titre).join(' · ')}</span>
        </button>
      )}
    </div>
  )
}
