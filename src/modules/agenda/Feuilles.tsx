/**
 * Fenêtres du bas (prototype) : fond assombri à 38 %, panneau arrondi de 28 px
 * qui monte en 300 ms, poignée de 36 × 4 px.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { evenementService } from '../famille/services/evenementService'
import { basculerModule, debutISO, finISO, modulesDe, supprimerEvenement } from '../../core/evenements/ficheEvenement'
import { CATEGORIES_EVENEMENT, MODULES, ORDRE_MODULES, categorieEvenement, styleTeinte } from '../../shared/utils/categoriesEvenement'
import type { CadragePhoto, CategorieEvenement, Evenement } from '../../shared/types'
import { Icone, cap, toast, type Occ } from './commun'
import type { ContenuEvenement } from '../../core/evenements/ficheEvenement'

export function Feuille({ fermer, children, label, className }: { fermer: () => void; children: ReactNode; label: string; className?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [fermer])
  // Glisser la poignée vers le bas ferme la fenêtre (au-delà de 90 px)
  const panneau = useRef<HTMLDivElement>(null)
  const glisse = useRef<{ y0: number; dy: number } | null>(null)
  const poser = (dy: number, anime: boolean) => {
    const p = panneau.current; if (!p) return
    p.style.transition = anime ? 'transform 220ms cubic-bezier(.2,.8,.2,1)' : 'none'
    p.style.transform = dy ? `translateY(${dy}px)` : ''
  }
  const poignee = {
    onPointerDown: (e: React.PointerEvent) => { glisse.current = { y0: e.clientY, dy: 0 }; e.currentTarget.setPointerCapture(e.pointerId) },
    onPointerMove: (e: React.PointerEvent) => { const g = glisse.current; if (!g) return; g.dy = Math.max(0, e.clientY - g.y0); poser(g.dy, false) },
    onPointerUp: () => { const g = glisse.current; glisse.current = null; if (!g) return; if (g.dy > 90) fermer(); else poser(0, true) },
    onPointerCancel: () => { glisse.current = null; poser(0, true) },
  }
  return createPortal(
    <div className={`ag-sheet${className ? ` ${className}` : ''}`}>
      <div className="shade" onClick={fermer} />
      <div className="panel" role="dialog" aria-modal="true" aria-label={label} ref={panneau}>
        <div className="grip" {...poignee}><div className="handle" /></div>
        {children}
      </div>
    </div>, document.body)
}

export function PucesCategories({ valeur, choisir }: { valeur: CategorieEvenement; choisir: (c: CategorieEvenement) => void }) {
  return (
    <div className="cats">
      {(Object.keys(CATEGORIES_EVENEMENT) as CategorieEvenement[]).map(k => {
        const c = CATEGORIES_EVENEMENT[k]
        return (
          <button key={k} type="button" className={`press${k === valeur ? ' on' : ''}`} style={styleTeinte(c.teinte)} onClick={() => choisir(k)}>
            <Icone nom={c.icone} taille={16} trait={2} />{c.libelle}
          </button>
        )
      })}
    </div>
  )
}

// ─── Modifier l'événement ────────────────────────────────────────────────────
export function FeuilleEdition({ e, fermer, apresSuppression }: { e: Evenement; fermer: () => void; apresSuppression: () => void }) {
  const [titre, setTitre] = useState(e.titre)
  const [cat, setCat] = useState<CategorieEvenement>(categorieEvenement(e))
  const [debut, setDebut] = useState(debutISO(e))
  const [fin, setFin] = useState(finISO(e) !== debutISO(e) ? finISO(e) : '')
  const d0 = new Date(e.dateDebut)
  const [heure, setHeure] = useState(e.journeeEntiere ? '' : (e.heureDebut ?? `${String(d0.getHours()).padStart(2, '0')}:${String(d0.getMinutes()).padStart(2, '0')}`))
  const [lieu, setLieu] = useState(e.lieu ?? '')
  const [cadrage, setCadrage] = useState<CadragePhoto>(e.photoFocus ?? 'centre')
  const [discret, setDiscret] = useState(!!e.discret)
  const [sur, setSur] = useState(false)

  async function enregistrer(ev: React.FormEvent) {
    ev.preventDefault()
    if (!titre.trim() || !debut) return
    await evenementService.update(e.id, {
      titre: titre.trim(), categorie: cat, dateDebut: `${debut}T${heure || '00:00'}`,
      dateFin: fin && fin >= debut ? `${fin}T00:00` : '', journeeEntiere: !heure, heureDebut: heure,
      lieu: lieu.trim() || undefined, photoFocus: cadrage, discret,
      // Choisir haut / centre / bas remplace le point d'intérêt placé dans la couverture
      ...(cadrage !== (e.photoFocus ?? 'centre') ? { photoCadrage: null } : {}),
    })
    fermer()
  }

  return (
    <Feuille fermer={fermer} label="Modifier l'événement">
      <h2>Modifier l'événement</h2>
      <form onSubmit={enregistrer}>
        <input className="fld" required value={titre} onChange={x => setTitre(x.target.value)} aria-label="Titre" />
        <PucesCategories valeur={cat} choisir={setCat} />
        <div className="two">
          <div><label className="lbl">Début</label><input className="fld" type="date" required value={debut} onChange={x => setDebut(x.target.value)} /></div>
          <div><label className="lbl">Fin</label><input className="fld" type="date" value={fin} onChange={x => setFin(x.target.value)} /></div>
        </div>
        <div className="two">
          <div><label className="lbl">Heure</label><input className="fld" type="time" value={heure} onChange={x => setHeure(x.target.value)} /></div>
          <div><label className="lbl">Lieu</label><input className="fld" value={lieu} onChange={x => setLieu(x.target.value)} /></div>
        </div>
        {e.photoId && (
          <>
            <label className="lbl">Cadrage de la photo</label>
            <div className="seg" style={{ marginBottom: 12 }}>
              {(['haut', 'centre', 'bas'] as CadragePhoto[]).map(k => (
                <button key={k} type="button" className={cadrage === k ? 'on' : ''} style={{ flex: 1 }} onClick={() => setCadrage(k)}>{cap(k)}</button>
              ))}
            </div>
          </>
        )}
        <button type="button" className={`toggle${discret ? ' on' : ''}`} onClick={() => setDiscret(!discret)} aria-pressed={discret}>
          <span><b style={{ display: 'block' }}>Période discrète</b><small className="mut" style={{ color: 'var(--text2)' }}>Une simple ligne dans le calendrier (ex : Ramadan)</small></span>
          <span className="sw" />
        </button>
        <button className="go press" style={{ marginTop: 16 }}>Enregistrer</button>
        {e.photoId && (
          <button type="button" className="go soft press" onClick={async () => { await evenementService.update(e.id, { photoId: null }); fermer() }}>Retirer la photo</button>
        )}
        <button type="button" className="danger-link" onClick={async () => {
          if (!sur) { setSur(true); return }
          const annuler = await supprimerEvenement(e.id)
          fermer(); apresSuppression()
          toast('Événement mis à la corbeille', annuler)
        }}>{sur ? 'Confirmer : mettre à la corbeille' : 'Supprimer l’événement'}</button>
      </form>
    </Feuille>
  )
}

// ─── Gérer les modules ───────────────────────────────────────────────────────
export function FeuilleModules({ e, contenu, fermer }: { e: Evenement; contenu: ContenuEvenement | undefined; fermer: () => void }) {
  const [sur, setSur] = useState<string | null>(null)
  const actifs = modulesDe(e)
  const nbElements = (m: string) => !contenu ? 0
    : m === 'checklist' ? contenu.taches.length : m === 'courses' ? contenu.courses.length : contenu.elements.filter(x => x.type === m).length
  return (
    <Feuille fermer={fermer} label="Modules">
      <h2>Modules</h2>
      <p className="mut" style={{ margin: '-6px 0 8px', color: 'var(--text2)' }}>Affiche seulement ce qui sert pour cet événement.</p>
      {ORDRE_MODULES.map(k => {
        const t = MODULES[k], on = actifs.includes(k), n = nbElements(k)
        return (
          <button key={k} type="button" className={`toggle${on ? ' on' : ''}`} onClick={async () => {
            if (on && n && sur !== k) { setSur(k); return }
            setSur(null); await basculerModule(e, k)
          }}>
            <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span className="mi" style={styleTeinte(t.teinte)}><Icone nom={t.icone} taille={18} /></span>
              <span><b>{t.libelle}</b>{on && n > 0 && <small className="mut" style={{ display: 'block', color: 'var(--text2)' }}>
                {sur === k ? `Touche encore pour retirer ${n} élément(s)` : `${n} élément(s)`}</small>}</span>
            </span>
            <span className="sw" />
          </button>
        )
      })}
      <button className="go press" style={{ marginTop: 16 }} onClick={fermer}>Terminé</button>
    </Feuille>
  )
}

export type { Occ }
