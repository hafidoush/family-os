/**
 * Séjour (refonte Agenda v2, étape 8) : jour par jour, événements proposés
 * (jamais reliés d'office), Ma semaine pendant ces dates, compléments de
 * valise. Rien n'est copié : un événement relié garde sa propre fiche.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../../core/db/database'
import { jourISO } from '../../core/agenda/agendaItems'
import { candidats, chronologie, suggestionsValise } from '../../core/evenements/sejour'
import { PAUSE } from '../../core/maSemaine/exceptions'
import { ajouterElement, elementsDuType, type ContenuEvenement } from '../../core/evenements/ficheEvenement'
import { evenementService } from '../famille/services/evenementService'
import type { Evenement } from '../../shared/types'
import { F, Icone, cap, toast } from './commun'

const vivant = (e: Evenement) => !e.deletedAt && !e.archive && !e.estModele

export function SectionSejour({ e, c }: { e: Evenement; c?: ContenuEvenement }) {
  const navigate = useNavigate()
  const tous = useLiveQuery(() => db.evenements.filter(vivant).toArray(), [])
  const modeles = useLiveQuery(() => db.modelesJournee.filter(m => !m.deletedAt).toArray(), [])
  if (!tous) return null
  const enfants = tous.filter(x => x.parentId === e.id)
  const proposes = candidats(e, tous)
  const jours = chronologie(e, enfants, c ? elementsDuType(c, 'programme') : [])
  const routine = e.routinePendant || 'habituel'
  const relier = async (x: Evenement) => {
    await evenementService.update(x.id, { parentId: e.id })
    toast(`« ${x.titre} » fait partie du séjour`, () => evenementService.update(x.id, { parentId: '' }))
  }
  const ouvrir = (id: string, k: string) => navigate(`/agenda/evenement/${id}?date=${k}`)

  return (
    <>
      <div className="sec"><h2>Jour par jour</h2></div>
      <div className="sj-jours">
        {jours.map(j => (
          <div key={j.jour} className="sj-j">
            <b>{cap(F.long(j.jour))}</b>
            {j.moments.length ? j.moments.map((m, i) => m.evenementId
              ? <button key={i} type="button" className="press" onClick={() => ouvrir(m.evenementId!, j.jour)}><span>{m.heure ?? 'Journée'}</span>{m.titre}<Icone nom="right" taille={16} /></button>
              : <div key={i}><span>{m.heure ?? '—'}</span>{m.titre}<small>programme</small></div>)
              : <small className="mut">Rien de prévu</small>}
          </div>
        ))}
      </div>

      {proposes.length > 0 && <>
        <div className="sec"><h2>Aussi pendant ces dates</h2></div>
        <p className="fe-why" style={{ marginTop: -6 }}>Ces événements ne sont pas reliés au séjour. Touche « Relier » pour les voir jour par jour ici.</p>
        <div className="sj-prop">
          {proposes.map(x => (
            <div key={x.id}>
              <span><b>{x.titre}</b><small>{F.short(jourISO(new Date(x.dateDebut)))}{x.journeeEntiere || !x.heureDebut ? '' : ` · ${x.heureDebut}`}</small></span>
              <button type="button" className="press" onClick={() => relier(x)}>Relier</button>
            </div>
          ))}
        </div>
      </>}

      <div className="sec"><h2>Ma semaine pendant ces dates</h2></div>
      <div className="rel sj-routine" role="radiogroup" aria-label="Ma semaine pendant ces dates">
        {[['habituel', 'Comme d’habitude'], [PAUSE, 'En pause'], ...(modeles ?? []).map(m => [m.id, m.nom])].map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={routine === k} className={`press${routine === k ? ' on' : ''}`}
            onClick={() => evenementService.update(e.id, { routinePendant: k === 'habituel' ? '' : k })}>{l}</button>
        ))}
      </div>
      <p className="fe-why">{routine === 'habituel' ? 'Les journées gardent leur routine habituelle.'
        : routine === PAUSE ? 'Ma semaine ne s’affiche pas pendant ces dates. Elle reprend toute seule après.'
        : 'Ce modèle remplace la routine habituelle pendant ces dates. Les modèles eux-mêmes ne changent pas.'}</p>
    </>
  )
}

/** Fait partie d'un séjour : lien vers lui, et « Retirer du séjour ». */
export function LienParent({ e }: { e: Evenement }) {
  const navigate = useNavigate()
  const parent = useLiveQuery(() => (e.parentId ? db.evenements.get(e.parentId) : undefined), [e.parentId])
  if (!parent || !vivant(parent)) return null
  return (
    <div className="sj-parent">
      <button type="button" className="press" onClick={() => navigate(`/agenda/evenement/${parent.id}`)}>
        <Icone nom="luggage" taille={16} />Fait partie de « {parent.titre} »
      </button>
      <button type="button" className="link" onClick={async () => {
        await evenementService.update(e.id, { parentId: '' })
        toast('Retiré du séjour', () => evenementService.update(e.id, { parentId: parent.id }))
      }}>Retirer</button>
    </div>
  )
}

/** Compléments de valise selon la saison, la durée, le trajet et ce qui est prévu. */
export function SuggestionsValise({ e, c }: { e: Evenement; c: ContenuEvenement }) {
  const enfants = useLiveQuery(() => db.evenements.filter(x => x.parentId === e.id && vivant(x)).toArray(), [e.id])
  if (!enfants) return null
  const deja = elementsDuType(c, 'valises').filter(x => (x.who || 'Commun') === 'Commun').map(x => x.texte)
  const s = suggestionsValise(e, enfants, deja)
  if (!s.length) return null
  return (
    <div className="card sj-sug">
      <b>Suggestions pour ce séjour</b>
      <small className="mut">Touche pour ajouter à la valise commune.</small>
      <div>
        {s.map(x => (
          <button key={x.texte} type="button" className="press" onClick={async () => {
            await ajouterElement(e.id, 'valises', { texte: x.texte, who: 'Commun' })
            toast(`« ${x.texte} » ajouté à la valise commune`)
          }}><Icone nom="plus" taille={14} />{x.texte}<small>{x.raison}</small></button>
        ))}
      </div>
    </div>
  )
}
