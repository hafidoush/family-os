/**
 * Vue mois : une case par jour (bandeau de date, puis la photo ou la couleur de
 * la catégorie). Pas de texte dans la case. Les périodes longues sont une ligne
 * discrète en bas des cases ; un événement sur plusieurs jours a un bandeau
 * sous sa semaine.
 */
import { useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ajouterJours, itemsDuJour, jourISO, type ItemAgenda } from '../../core/agenda/agendaItems'
import { IconeCategorie } from './Pastille'
import { PhotoEvenement } from './PhotoEvenement'
import { JOURS_COURTS, MOIS, lundiDe, useAgenda } from './useAgenda'

export function VueMois({ annee, mois, changerMois }: { annee: number; mois: number; changerMois: (delta: number) => void }) {
  const navigate = useNavigate()
  const premier = jourISO(new Date(annee, mois, 1))
  const dernier = jourISO(new Date(annee, mois + 1, 0))
  const debut = lundiDe(premier)
  const fin = ajouterJours(lundiDe(dernier), 6)
  const items = useAgenda(debut, fin)
  const aujourdhui = jourISO(new Date())

  const semaines = useMemo(() => {
    const s: string[][] = []
    for (let l = debut; l <= fin; l = ajouterJours(l, 7)) s.push(Array.from({ length: 7 }, (_, i) => ajouterJours(l, i)))
    return s
  }, [debut, fin])

  // Glissement horizontal pour changer de mois
  const depart = useRef<{ x: number; y: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => { depart.current = { x: e.clientX, y: e.clientY } }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = depart.current; depart.current = null
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) changerMois(dx < 0 ? 1 : -1)
  }

  return (
    <section className="mois" aria-label={`${MOIS[mois]} ${annee}`}>
      <div className="mois__entete">
        <button type="button" className="agenda__fleche" aria-label="Mois précédent" onClick={() => changerMois(-1)}>‹</button>
        <h2 className="mois__titre">{MOIS[mois]} <span>{annee}</span></h2>
        <button type="button" className="agenda__fleche" aria-label="Mois suivant" onClick={() => changerMois(1)}>›</button>
      </div>
      <div className="mois__jours" aria-hidden="true">{JOURS_COURTS.map((j, i) => <span key={i}>{j}</span>)}</div>

      <div className="mois__grille" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        {semaines.map(semaine => {
          const longs = multiJours(items ?? [], semaine[0], semaine[6])
          return (
            <div key={semaine[0]} className="mois__semaine">
              <div className="mois__cases">
                {semaine.map(jour => (
                  <CaseJour key={jour} jour={jour} items={items ? itemsDuJour(items, jour) : []}
                    horsMois={jour < premier || jour > dernier} aujourdhui={jour === aujourdhui}
                    ouvrir={() => navigate(`/agenda/jour/${jour}`)} />
                ))}
              </div>
              {longs.map(l => (
                <button key={l.cle} type="button" className="mois__bandeau" onClick={() => navigate(`/agenda/jour/${l.date < semaine[0] ? semaine[0] : l.date}`)}
                  style={{
                    gridColumnStart: Math.max(1, joursDepuis(semaine[0], l.date) + 1),
                    gridColumnEnd: Math.min(8, joursDepuis(semaine[0], l.dateFin!) + 2),
                  }}>
                  {l.categorie && <IconeCategorie categorie={l.categorie} taille={12} />}
                  <span>{l.titre}</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function joursDepuis(de: string, a: string): number {
  const [y1, m1, d1] = de.split('-').map(Number), [y2, m2, d2] = a.split('-').map(Number)
  return Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86400000)
}

/** Événements visibles sur plusieurs jours qui recouvrent la semaine. */
function multiJours(items: ItemAgenda[], lundi: string, dimanche: string): ItemAgenda[] {
  return items.filter(i => i.source === 'evenement' && !i.discret && i.dateFin && i.date <= dimanche && i.dateFin >= lundi)
}

function CaseJour({ jour, items, horsMois, aujourdhui, ouvrir }: {
  jour: string; items: ItemAgenda[]; horsMois: boolean; aujourdhui: boolean; ouvrir: () => void
}) {
  const evenements = items.filter(i => i.source === 'evenement' && !i.discret)
  const discrets = items.filter(i => i.discret)
  const premier = evenements[0]
  const numero = Number(jour.slice(8))
  const titres = [...evenements, ...discrets].map(i => i.titre).join(', ')
  return (
    <button type="button" onClick={ouvrir}
      className={`case${horsMois ? ' case--hors-mois' : ''}${aujourdhui ? ' case--aujourdhui' : ''}`}
      aria-label={`${numero}${titres ? ` : ${titres}` : ''}`}>
      <span className="case__date"><span className="case__numero">{numero}</span></span>
      <span className="case__cadre">
        {premier?.categorie && (
          <PhotoEvenement className="case__visuel" photoId={premier.photoId} categorie={premier.categorie} taille="calendrier" tailleIcone={16} />
        )}
        {evenements.length > 1 && <span className="case__plus">+{evenements.length - 1}</span>}
      </span>
      {discrets.length > 0 && <span className="case__discret" title={discrets.map(d => d.titre).join(', ')} />}
    </button>
  )
}
