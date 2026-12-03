/**
 * Dupliquer, enregistrer comme modèle, créer depuis un modèle (refonte
 * Agenda v2, étape 7). Une seule feuille, trois usages.
 */
import { useState } from 'react'
import { copierEvenement } from '../../core/evenements/modeles'
import { supprimerEvenement } from '../../core/evenements/ficheEvenement'
import type { Evenement } from '../../shared/types'
import { Icone, toast } from './commun'
import { Feuille } from './Feuilles'

export type ModeCopie = 'copie' | 'modele' | 'depuisModele'

export function FeuilleCopie({ e, mode, occurrence, affichee, ouvrir, fermer }: {
  e: Evenement; mode: ModeCopie; occurrence?: string; affichee?: string
  ouvrir: (id: string, date: string) => void; fermer: () => void
}) {
  const [titre, setTitre] = useState(e.titre)
  const [date, setDate] = useState('')
  const [sur, setSur] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const TEXTES: Record<ModeCopie, { h: string; aide: string; bouton: string }> = {
    copie: {
      h: 'Dupliquer', bouton: 'Créer la copie',
      aide: 'Espaces, préparatifs, programme et idées sont repris, rien n’est coché. Les dates suivent la nouvelle date. La liste de courses n’est pas reprise.',
    },
    modele: {
      h: 'Enregistrer comme modèle', bouton: 'Enregistrer le modèle',
      aide: 'Le modèle garde les espaces, les préparatifs (avec leur délai avant l’événement), le programme et les idées. Il n’apparaît pas dans le calendrier ; tu le retrouves dans Événements › Modèles.',
    },
    depuisModele: {
      h: e.titre, bouton: 'Créer l’événement',
      aide: 'Les préparatifs se placent tout seuls avant la date choisie. La liste de courses reste à faire.',
    },
  }
  const t = TEXTES[mode]
  return (
    <Feuille fermer={fermer} label={t.h}>
      <h2>{t.h}</h2>
      <form onSubmit={async x => {
        x.preventDefault()
        if (enCours || !titre.trim() || (mode !== 'modele' && !date)) return
        setEnCours(true)
        try {
          if (mode === 'modele') {
            await copierEvenement(e, { modele: true, titre, occurrence, affichee })
            fermer(); toast('Modèle enregistré')
          } else {
            const id = await copierEvenement(e, { debut: date, titre, occurrence, affichee })
            fermer(); ouvrir(id, date)
            toast(mode === 'copie' ? 'Copie créée' : 'Événement créé')
          }
        } finally { setEnCours(false) }
      }}>
        <input className="fld" required value={titre} onChange={y => setTitre(y.target.value)} aria-label="Nom" placeholder="Nom" autoComplete="off" />
        {mode !== 'modele' && <>
          <label className="lbl"><Icone nom="cal" taille={18} />Pour le</label>
          <input className="fld" type="date" required value={date} onChange={y => setDate(y.target.value)} aria-label="Date" />
        </>}
        <p className="aide">{t.aide}</p>
        <button className="go press" disabled={enCours}>{t.bouton}</button>
        {mode === 'depuisModele' && (
          <button type="button" className="danger-link" onClick={async () => {
            if (!sur) { setSur(true); return }
            const annuler = await supprimerEvenement(e.id)
            fermer(); toast('Modèle supprimé', annuler)
          }}>{sur ? 'Confirmer : supprimer le modèle' : 'Supprimer ce modèle'}</button>
        )}
      </form>
    </Feuille>
  )
}
