/**
 * Mode Jour J (refonte Agenda v2, étape 6) : le jour de l'événement, une seule
 * feuille avec l'étape en cours, la suivante et ce qu'il reste à préparer.
 * Lecture seule, sauf cocher : rien n'est déplacé ni copié.
 */
import { elementsDuType, modifierElement, type ContenuEvenement } from '../../core/evenements/ficheEvenement'
import { etapeEnCours, trierProgramme } from '../../core/evenements/programme'
import { TacheService } from '../maison/services/TacheService'
import { Ck, Icone } from './commun'
import { Feuille } from './Feuilles'
import { useMaintenant } from './Frise'

const STP = ['à préparer', 'prêt']

export function FeuilleJourJ({ c, jour, fermer }: { c: ContenuEvenement; jour: string; fermer: () => void }) {
  const maintenant = useMaintenant(true)
  const etapes = trierProgramme(elementsDuType(c, 'programme').filter(x => !x.date || x.date === jour))
  const i = etapeEnCours(etapes, maintenant)
  const avantDebut = !!etapes[0]?.time && maintenant < Number(etapes[0].time.slice(0, 2)) * 60 + Number(etapes[0].time.slice(3, 5))
  const actuelle = avantDebut ? undefined : etapes[i]
  const suivante = avantDebut ? etapes[0] : etapes[i + 1]
  const taches = c.taches.filter(t => t.statut !== 'fait')
  const prep = elementsDuType(c, 'prep').filter(x => (x.st ?? 0) < 2)
  const reste = taches.length + prep.length

  return (
    <Feuille fermer={fermer} label="Jour J" className="jj">
      <h2>Jour J</h2>
      {etapes.length > 0 && (
        <div className="jj-etapes">
          {actuelle && <div className="jj-e on"><small>En ce moment{actuelle.time ? ` · ${actuelle.time}` : ''}</small><b>{actuelle.texte}</b>{actuelle.responsable && <small>Avec {actuelle.responsable}</small>}</div>}
          {suivante && <div className="jj-e"><small>Ensuite{suivante.time ? ` · ${suivante.time}` : ''}</small><b>{suivante.texte}</b>{suivante.responsable && <small>Avec {suivante.responsable}</small>}</div>}
          {!suivante && actuelle && <p className="jj-fin">C’est la dernière étape du programme.</p>}
        </div>
      )}
      <div className="jj-grp">{reste ? `Il reste ${reste} chose${reste > 1 ? 's' : ''}` : 'Tout est prêt'}</div>
      <div className="jj-list">
        {taches.map(t => (
          <div key={t.id} className="jj-l"><Ck on={false} onClick={() => TacheService.completerTache(t.id)} /><span>{t.titre}</span></div>
        ))}
        {prep.map(x => (
          <div key={x.id} className="jj-l">
            <Ck on={false} onClick={() => modifierElement(x.id, { st: 2 })} />
            <span>{x.texte}<small>{STP[x.st ?? 0]} · à emporter</small></span>
          </div>
        ))}
        {!reste && <div className="empty"><Icone nom="check" taille={20} /> Profite de ta journée.</div>}
      </div>
    </Feuille>
  )
}
