/**
 * Choix de la couverture (refonte Agenda v2, étape 3, maquette « Couverture ») :
 * les 3 photos du thème, ta photothèque, ou aucune couverture. Une seule image
 * source : toucher une vignette place le point d'intérêt, les 3 cadrages suivent.
 * Rien n'est enregistré ici : `valider` rend le choix à l'écran qui l'a ouvert.
 */
import { useRef, useState } from 'react'
import { ajouterPhoto } from '../../core/photos/photosEvenements'
import { THEMES_PHOTO, adresseBib, lireRef, photosDuTheme, positionCadrage } from '../../core/photos/bibliotheque'
import { Feuille } from './Feuilles'
import { Icone, toast, usePhoto } from './commun'

export interface ChoixCouverture { photoId: string | null; cadrage?: { x: number; y: number } }

export function FeuilleCouverture({ theme, photoId, cadrage, valider, fermer }: {
  theme: string; photoId: string | null | undefined; cadrage?: { x: number; y: number }
  valider: (c: ChoixCouverture) => void; fermer: () => void
}) {
  const depart = (photoId && lireRef(photoId)?.theme) || (theme in THEMES_PHOTO ? theme : 'rdv')
  const [th, setTh] = useState(depart)
  const [sel, setSel] = useState<string | null>(photoId ?? null)
  const [point, setPoint] = useState(cadrage)
  const [envoi, setEnvoi] = useState(false)
  const fichier = useRef<HTMLInputElement>(null)
  const apercu = usePhoto(sel ?? undefined, 'couverture')
  const position = positionCadrage(point, '50% 50%')

  function choisir(id: string | null) { setSel(id); setPoint(undefined) }
  function placer(ev: React.MouseEvent<HTMLDivElement>) {
    const r = ev.currentTarget.getBoundingClientRect()
    setPoint({ x: ((ev.clientX - r.left) / r.width) * 100, y: ((ev.clientY - r.top) / r.height) * 100 })
  }
  async function photoPerso(f: File) {
    setEnvoi(true)
    try { choisir(await ajouterPhoto(f)) } catch { toast('La photo n’a pas pu être ajoutée') } finally { setEnvoi(false) }
  }

  return (
    <Feuille fermer={fermer} label="Choisir la couverture" className="cv">
      <div className="pj-tete">
        <div><small>Couverture · {THEMES_PHOTO[th]}</small><h2>Choisis une photo</h2></div>
        <button type="button" className="pj-x press" onClick={fermer} aria-label="Fermer"><Icone nom="x" taille={18} trait={2.2} /></button>
      </div>

      <div className="cv-grille">
        {photosDuTheme(th).map((id, i) => (
          <button key={id} type="button" className={`press${sel === id ? ' on' : ''}`} onClick={() => choisir(id)} aria-label={`Photo ${i + 1}`} aria-pressed={sel === id}>
            <img src={adresseBib(id, 'calendrier')!} alt="" />
          </button>
        ))}
      </div>

      <div className="cv-themes" role="list" aria-label="Autres thèmes">
        {Object.entries(THEMES_PHOTO).map(([k, n]) => (
          <button key={k} type="button" role="listitem" className={`press${k === th ? ' on' : ''}`} onClick={() => setTh(k)}>{n}</button>
        ))}
      </div>

      <div className="cv-actions">
        <button type="button" className="press" onClick={() => fichier.current?.click()} disabled={envoi}>
          <Icone nom="image" taille={18} />{envoi ? 'Préparation…' : 'Ma photothèque'}
        </button>
        <button type="button" className={`press${sel === null ? ' on' : ''}`} onClick={() => choisir(null)}>
          <Icone nom="trash" taille={18} />Sans couverture
        </button>
      </div>
      <input ref={fichier} type="file" accept="image/*" hidden onChange={x => { const f = x.target.files?.[0]; x.target.value = ''; if (f) photoPerso(f) }} />

      {sel && apercu && (
        <>
          <div className="pj-lbl"><span>Cadrage : une seule image, trois usages</span></div>
          <div className="cv-cadrages">
            {([['1 / 1', 'Case'], ['4 / 3', 'Panneau'], ['16 / 10', 'Fiche']] as const).map(([r, n]) => (
              <span key={n}>
                <div onClick={placer} style={{ aspectRatio: r }}><img src={apercu} alt="" style={{ objectPosition: position }} /></div>
                <small>{n}</small>
              </span>
            ))}
          </div>
          <p className="pj-legende">Touche une vignette pour placer le point d’intérêt.</p>
        </>
      )}

      <button type="button" className="go press" style={{ marginTop: 14 }} onClick={() => { valider({ photoId: sel, cadrage: sel ? point : undefined }); fermer() }}>Valider</button>
    </Feuille>
  )
}
