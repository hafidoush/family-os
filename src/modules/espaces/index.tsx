/**
 * FAMILY OS — Espaces (phase 2)
 * Les modules spécialisés, en grandes cartes. Rien n'est déplacé : chaque carte
 * ouvre le module existant, à sa même adresse.
 */
import { useNavigate } from 'react-router-dom'
import { EnTetePage } from '../../shared/components/layout/EnTetePage/EnTetePage'
import './espaces.css'

interface Espace {
  nom: string
  description: string
  chemin: string
  teinte: string
  liens?: { nom: string; chemin: string; onglet?: string }[]
}

const ESPACES: Espace[] = [
  { nom: 'Cuisine', description: 'Menus, recettes et stocks', chemin: '/cuisine', teinte: 'ambre' },
  { nom: 'Courses', description: 'Liste de courses et catalogue des produits', chemin: '/courses', teinte: 'ambre',
    liens: [{ nom: 'Liste de courses', chemin: '/courses', onglet: 'liste' }, { nom: 'Produits', chemin: '/courses', onglet: 'produits' }] },
  { nom: 'Enfants', description: 'Activités, programme et progrès', chemin: '/enfants', teinte: 'ciel',
    liens: [{ nom: 'Activités du jour', chemin: '/activites-du-jour' }, { nom: 'Programme du jour', chemin: '/programme-du-jour' }] },
  { nom: 'Maison', description: 'Ménage à la demande et décoration', chemin: '/menage', teinte: 'sauge',
    liens: [{ nom: 'Ménage', chemin: '/menage' }, { nom: 'Pièces et projets', chemin: '/maison-deco' }] },
  { nom: 'Famille', description: 'Membres, réunions, souvenirs et réceptions', chemin: '/famille', teinte: 'lavande',
    liens: [{ nom: 'Membres et souvenirs', chemin: '/famille' }, { nom: 'Réceptions', chemin: '/receptions' }] },
  { nom: 'Moi', description: 'Soin de soi, wishlist, sport et pensées', chemin: '/myself', teinte: 'rose',
    liens: [{ nom: 'Soin de soi, sport', chemin: '/myself' }, { nom: 'Mes pensées', chemin: '/pensees' }] },
  { nom: 'Routines', description: 'Les repères de la journée', chemin: '/prieres', teinte: 'lavande',
    liens: [{ nom: 'Prière', chemin: '/prieres' }] },
  { nom: 'Finances', description: 'Budget et enveloppes', chemin: '/budget', teinte: 'sable' },
  { nom: 'Achats', description: 'Ce qu’il faut acheter, par catégorie', chemin: '/achats', teinte: 'peche' },
]

export default function EspacesPage() {
  const navigate = useNavigate()
  return (
    <div className="espaces">
      <EnTetePage titre="Espaces" parametres />
      <div className="espaces__grille">
        {ESPACES.map(e => (
          <article key={e.nom} className={`espace espace--${e.teinte}`}>
            <button type="button" className="espace__principal" onClick={() => navigate(e.chemin)}>
              <span className="espace__nom">{e.nom}</span>
              <span className="espace__description">{e.description}</span>
            </button>
            {e.liens && (
              <div className="espace__liens">
                {e.liens.map(l => (
                  <button key={l.nom} type="button" className="espace__lien"
                    onClick={() => navigate(l.chemin, l.onglet ? { state: { tab: l.onglet } } : undefined)}>{l.nom}</button>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
