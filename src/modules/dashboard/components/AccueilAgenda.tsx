/**
 * FAMILY OS — Blocs de l'accueil reliés à l'Agenda (phase 2)
 * Remplacent la grille « Au programme aujourd'hui ». Règle : un bloc sans
 * information utile aujourd'hui ne s'affiche pas (pas de carte vide, pas de « 0/0 »).
 *   4. La semaine en un coup d'œil  5. Prochain événement
 *   6. À ne pas oublier (3 tâches)  6 bis. À anticiper  7. Activité du jour (mercredi et vacances)
 *
 * Accueil (03/12) : carte Maintenant / Ensuite en deux parties, flèches pour
 * changer de semaine au-dessus de la bande, carte Prochain événement avec photo.
 *
 * Refonte Agenda v2, étape 9 : la bande de la semaine est celle de la vue
 * Semaine (photos comprises) et ouvre le panneau du jour commun ; « À anticiper »
 * montre les préparatifs d'événement des 7 prochains jours.
 */
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../../core/db/database'
import { ajouterJours, getAgendaItems, itemsDuJour, jourISO } from '../../../core/agenda/agendaItems'
import { getInfoJour } from '../../../shared/utils/calendrierScolaire'
import { TacheService } from '../../maison/services/TacheService'
import { F, Thumb, cap } from '../../agenda/commun'
import { Icone } from '../../../shared/components/IconeAgenda/IconeAgenda'
import { styleTeinte } from '../../../shared/utils/categoriesEvenement'
import type { BlocJournee } from '../../../shared/types'
import { BandeSemaine } from '../../agenda/Semaine'
import { PanneauJour } from '../../agenda/PanneauJour'
import { aAnticiper, quandAnticiper } from '../../../core/evenements/anticiper'
import '../../agenda/agenda.css'
import { TEINTE_FAMILLE, useModeleDuJour, useMaintenant } from '../../agenda/Frise'
import { blocEnCours, heureAffichee, minutes } from '../../../core/maSemaine/modeles'
import { ProchainePriereAccueil } from '../../../shared/components/Prieres/Prieres'
import './AccueilAgenda.css'

/**
 * Carte « Maintenant / Ensuite » : à gauche le bloc en cours (plus de place),
 * à droite le suivant. Couleurs et icônes = celles des blocs de Ma semaine.
 * Toucher ouvre la page du jour.
 */
function LigneMaintenant({ aujourdhui }: { aujourdhui: string }) {
  const navigate = useNavigate()
  const { modele } = useModeleDuJour(aujourdhui)
  const m = useMaintenant(true)
  if (!modele) return null
  const b = modele.blocs
  const en = blocEnCours(b, m)
  const ensuite = b.find(x => minutes(x.debut) > m)
  if (!en && !ensuite) return null
  const teinte = (x: BlocJournee) => styleTeinte(TEINTE_FAMILLE[x.famille])
  return (
    <button type="button" className="accueil-carte accueil-mx" onClick={() => navigate(`/agenda/jour/${aujourdhui}`)}>
      {en && (
        <span className="accueil-mx__now">
          <span className="accueil-mx__rond" style={teinte(en)}><Icone nom={en.icone} taille={20} /></span>
          <span className="accueil-mx__texte">
            <span className="accueil-mx__haut">
              <span className="accueil-mx__pastille" style={teinte(en)}>Maintenant</span>
              {en.fin && <span className="accueil-mx__heure">jusqu'à {heureAffichee(en.fin)}</span>}
            </span>
            <span className="accueil-mx__titre">{en.titre}</span>
          </span>
        </span>
      )}
      {en && ensuite && <span className="accueil-mx__sep" aria-hidden="true" />}
      {ensuite && (
        <span className="accueil-mx__next">
          <span className="accueil-mx__haut">
            <span className="accueil-mx__mini" style={{ color: teinte(ensuite).color }}><Icone nom={ensuite.icone} taille={15} /></span>
            <span className="accueil-mx__pastille" style={teinte(ensuite)}>Ensuite</span>
          </span>
          <span className="accueil-mx__titre accueil-mx__titre--next">{ensuite.titre}</span>
        </span>
      )}
    </button>
  )
}

/** « Semaine du 3 au 9 décembre », « du 28 décembre au 3 janvier », années si elles diffèrent. */
function libelleSemaine(debut: string, fin: string): string {
  const [a1, m1, j1] = debut.split('-').map(Number)
  const [a2, m2] = fin.split('-').map(Number)
  const annees = a1 !== a2
  const d = (k: string) => F.dm(k) + (annees ? ` ${k.slice(0, 4)}` : '')
  return m1 === m2 && !annees ? `Semaine du ${j1} au ${F.dm(fin)}` : `Semaine du ${d(debut)} au ${d(fin)}`
}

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

  const anticiper = useLiveQuery(async () => {
    const taches = await db.taches.filter(t => !!t.evenementAssocie && !t.deletedAt && !t.archive && t.statut !== 'fait' && !!t.dateEcheance).toArray()
    const evenements = await db.evenements.bulkGet([...new Set(taches.map(t => t.evenementAssocie!))])
    return aAnticiper(taches, evenements.filter(e => !!e) as NonNullable<typeof evenements[number]>[], aujourdhui).slice(0, 3)
  }, [aujourdhui])
  const [panneau, setPanneau] = useState<string | null>(null)
  // Navigation entre les semaines : 0 = les 7 jours à partir d'aujourd'hui
  const [decalage, setDecalage] = useState(0)
  const debutBande = ajouterJours(aujourdhui, 7 * decalage)
  const finBande = ajouterJours(debutBande, 6)
  const bande = useLiveQuery(() => getAgendaItems(debutBande, finBande), [debutBande])

  const info = getInfoJour(new Date())
  const jourActivite = info.vacances || new Date().getDay() === 3
  const activites = jourActivite && semaine ? itemsDuJour(semaine, aujourdhui).filter(i => i.source === 'activite' && !i.fait) : []

  return (
    <div className="accueil-agenda">
      {/* 3. Maintenant · Ensuite (« Ma semaine ») */}
      <LigneMaintenant aujourdhui={aujourdhui} />
      {/* Prochaine prière : toujours visible, même si le bloc suivant est autre chose */}
      <ProchainePriereAccueil ouvrir={() => navigate(`/agenda/jour/${aujourdhui}`)} />

      {/* 4. La semaine en un coup d'œil : même bande que la vue Semaine, toucher un jour ouvre son panneau */}
      <div className="accueil-semnav">
        <button type="button" className="accueil-semnav__fleche" onClick={() => setDecalage(d => d - 1)} aria-label="Sept jours précédents"><Icone nom="left" taille={18} trait={2} /></button>
        <span className="accueil-semnav__libelle" aria-live="polite">{libelleSemaine(debutBande, finBande)}</span>
        <button type="button" className="accueil-semnav__fleche" onClick={() => setDecalage(d => d + 1)} aria-label="Sept jours suivants"><Icone nom="right" taille={18} trait={2} /></button>
      </div>
      {bande && (
        <section className="ag accueil-bande" aria-label="La semaine">
          <BandeSemaine debut={debutBande} items={bande} choisi={panneau ?? ''} choisir={setPanneau} />
        </section>
      )}
      {panneau && <PanneauJour k={panneau} fermer={() => setPanneau(null)} />}

      {/* 5. Prochain événement */}
      {prochain && (
        <button type="button" className="accueil-carte accueil-prochain" onClick={() => navigate(`/agenda/evenement/${prochain.evt.sourceId}?date=${prochain.evt.date}`)}>
          {prochain.evt.categorie && <Thumb className="accueil-prochain__visuel" o={{ categorie: prochain.evt.categorie, photoId: prochain.evt.photoId, photoFocus: prochain.evt.photoFocus }} taille={26} />}
          <span className="accueil-prochain__texte">
            <span className="accueil-carte__etiquette">Prochain événement</span>
            <span className="accueil-prochain__titre">{prochain.evt.titre}</span>
            <span className="accueil-prochain__date">
              <Icone nom="cal" taille={14} />
              {cap(F.long(prochain.evt.date))}{prochain.evt.heure ? ` · ${heureAffichee(prochain.evt.heure)}` : ''}
            </span>
            <span className="accueil-prochain__bas">
              <span className="accueil-prochain__pastille">
                {dansNJours(Math.round((+new Date(`${prochain.evt.date}T00:00:00`) - +new Date(`${aujourdhui}T00:00:00`)) / 86400000))}
              </span>
              {prochain.preparatifs > 0 && <span className="accueil-prochain__quand">{prochain.preparatifs} préparatif{prochain.preparatifs > 1 ? 's' : ''} restant{prochain.preparatifs > 1 ? 's' : ''}</span>}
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

      {/* 6 bis. À anticiper : préparatifs d'événement de demain à J+7 */}
      {!!anticiper?.length && (
        <section className="accueil-carte">
          <h2 className="accueil-carte__etiquette">À anticiper</h2>
          <ul className="accueil-taches">
            {anticiper.map(({ tache, evenement, echeance, date }) => (
              <li key={tache.id} className="accueil-tache">
                <button type="button" className="accueil-tache__case" role="checkbox" aria-checked={false}
                  aria-label={`Marquer « ${tache.titre} » comme faite`} onClick={() => TacheService.completerTache(tache.id)} />
                <button type="button" className="accueil-anticiper" onClick={() => navigate(`/agenda/evenement/${evenement.id}?date=${date}`)}>
                  <span className="accueil-tache__titre">{tache.titre}</span>
                  <span className="accueil-anticiper__quand">{quandAnticiper(echeance, aujourdhui)} · {evenement.titre}</span>
                </button>
              </li>
            ))}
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
