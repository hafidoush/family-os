/**
 * Fiche événement. Refonte v2 (étape 5) : fiche simple pour un rendez-vous
 * (couverture, titre, date, lieu, notes, « Organiser davantage ») ; sinon
 * prochaine action, cartes avec de vrais compteurs, ajout intelligent.
 */
import { SANS_PHOTO, estSansPhoto, photoAffichee } from '../../core/photos/photoEvenement'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../../core/db/database'
import { occurrences } from '../../core/agenda/agendaItems'
import { basculerModule, finISO, modulesAffiches } from '../../core/evenements/ficheEvenement'
import { ajouterDansEvenement, carteModule, echeanceRelative, espacesSuggeres, prochaineAction } from '../../core/evenements/tableauEvenement'
import { DESTINATIONS, router, type Destination } from '../../core/evenements/routageAjout'
import { evenementService } from '../famille/services/evenementService'
import { CATEGORIES_EVENEMENT, CATEGORIES_LEGERES, MODULES, categorieEvenement, positionPhoto, styleTeinte } from '../../shared/utils/categoriesEvenement'
import { F, Icone, Page, add, cap, dd, iso, plage, tIso, toast, useContenu, usePhoto } from './commun'
import { FeuilleCouverture } from './Couverture'
import { FeuilleEdition, FeuilleModules } from './Feuilles'
import { FeuilleJourJ } from './JourJ'
import { FeuilleCopie, type ModeCopie } from './Copies'
import { LienParent, SectionSejour } from './Sejour'
import { estPeriode } from '../../core/evenements/sejour'
import { estSerie, libelleRepetition, origineOccurrence, repetitionDe } from '../../core/agenda/series'
import type { Evenement } from '../../shared/types'

/** Occurrence affichée : celle demandée (?date=), sinon la prochaine (les anniversaires reviennent chaque année). */
export function occurrenceAffichee(e: Evenement, demande: string | null): string {
  const t = tIso()
  return demande && /^\d{4}-\d{2}-\d{2}$/.test(demande) ? demande : (occurrences(e, t, add(t, 400))[0] ?? iso(new Date(e.dateDebut)))
}

export function FicheEvenement() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const e = useLiveQuery(() => (id ? db.evenements.get(id) : undefined), [id])
  // Série (étape 7) : l'occurrence affichée garde ses propres préparatifs
  const affichee = e ? occurrenceAffichee(e, params.get('date')) : undefined
  const occ = e && affichee && estSerie(e) ? origineOccurrence(e, affichee) : undefined
  const contenu = useContenu(id, occ)
  const [feuille, setFeuille] = useState<'edition' | 'modules' | null>(null)
  const [couverture, setCouverture] = useState(false)
  const url = usePhoto(e ? photoAffichee(e) : undefined, 'couverture')
  const [notes, setNotes] = useState<string | null>(null)
  const [orga, setOrga] = useState(false)
  const [saisie, setSaisie] = useState('')
  const [dest, setDest] = useState<Destination | null>(null)
  const [jourJ, setJourJ] = useState(false)
  const [copie, setCopie] = useState<ModeCopie | null>(null)

  if (e === undefined) return null
  if (!e || e.deletedAt) return <Page><div className="card empty" style={{ marginTop: 24 }}>Cet événement est dans la corbeille (Paramètres › Données).</div></Page>

  const t = tIso()
  const cat = categorieEvenement(e), c = CATEGORIES_EVENEMENT[cat]
  // Occurrence affichée : celle demandée, sinon la prochaine (les anniversaires reviennent chaque année)
  const duree = dd(finISO(e), iso(new Date(e.dateDebut)))
  const debut = affichee!
  const rep = estSerie(e) ? repetitionDe(e) : 'non'
  const fin = add(debut, duree)
  // Activés, plus ceux qui ont déjà du contenu (jamais de préparatif caché)
  const modules = modulesAffiches(e, contenu)
  const n = dd(debut, t)
  const heure = e.journeeEntiere ? undefined : (e.heureDebut ?? `${String(new Date(e.dateDebut).getHours()).padStart(2, '0')}:${String(new Date(e.dateDebut).getMinutes()).padStart(2, '0')}`)
  const leger = CATEGORIES_LEGERES.includes(cat) && !modules.length
  const action = contenu && modules.includes('checklist') ? prochaineAction(contenu.taches) : null
  const quand = fin < t ? 'terminé' : n <= 0 ? 'en cours' : n === 1 ? 'demain' : `dans ${n} jours`
  const route = router(saisie)
  const zoneNotes = (
    <textarea className="notes" placeholder="Adresse, horaires, codes, idées…" value={notes ?? (e.notes === 'demo' ? '' : e.notes ?? '')}
      onChange={x => setNotes(x.target.value)}
      onBlur={async () => { if (notes !== null && notes !== (e.notes ?? '')) await evenementService.update(e.id, { notes }) }} />
  )


  return (
    <Page>
      <div className="cover" style={styleTeinte(c.teinte)}>
        {url ? <img src={url} alt="" style={{ objectPosition: positionPhoto(e) }} />
          : <button type="button" className="addphoto press" onClick={() => setCouverture(true)}><Icone nom="camera" taille={20} /> Ajouter une photo</button>}
        <button type="button" className="gbtn l press" onClick={() => navigate(-1)} aria-label="Retour"><Icone nom="left" taille={22} trait={2.2} /></button>
        <button type="button" className="gbtn r1 press" onClick={() => setFeuille('edition')} aria-label="Modifier"><Icone nom="pencil" taille={20} /></button>
        {url && <button type="button" className="gbtn r2 press" onClick={() => setCouverture(true)} aria-label="Changer la couverture"><Icone nom="camera" taille={20} /></button>}
      </div>
      {couverture && (
        <FeuilleCouverture theme={e.theme ?? c.theme} photoId={estSansPhoto(e.photoId) ? null : photoAffichee(e)} cadrage={e.photoCadrage} fermer={() => setCouverture(false)}
          valider={async ch => {
            await evenementService.update(e.id, { photoId: ch.photoId ?? SANS_PHOTO, photoCadrage: ch.cadrage ?? null })
            toast(ch.photoId ? 'Couverture mise à jour' : 'Couverture retirée')
          }} />
      )}

      <div style={{ marginTop: 18 }}>
        <span style={{ color: styleTeinte(c.teinte).color, fontWeight: 800, fontSize: 13 }}>{c.libelle}</span>
        <h1 className="etitle">{e.titre}</h1>
        <div className="meta"><Icone nom="cal" taille={18} /> {debut === fin ? cap(F.full(debut)) : plage(debut, fin)}{heure ? ` · ${heure}` : ''}{e.heureFin && heure ? ` – ${e.heureFin}` : ''}{quand ? ` · ${quand}` : ''}</div>
        {e.lieu && <div className="meta"><Icone nom="pin" taille={18} /> {e.lieu}</div>}
        <LienParent e={e} />
        {rep !== 'non' && (
          <div className="meta"><Icone nom="clock" taille={18} /> {rep === 'perso' ? 'Se répète' : libelleRepetition(rep, e.regleRecurrence?.dateDebutRecurrence ?? debut)}
            {occ && occ !== debut ? ` · déplacé (prévu le ${F.dm(occ)})` : ''}</div>
        )}
      </div>

      {leger ? (
        <>
          <div className="sec" style={{ marginTop: 20 }}><h2>Notes</h2></div>
          {zoneNotes}
          <button type="button" className="fe-orga card press" onClick={() => setOrga(!orga)} aria-expanded={orga}>
            <span className="mi" style={styleTeinte('lavande')}><Icone nom="sparkle" taille={20} /></span>
            <span><b>Organiser davantage</b><small>Préparatifs, achats, programme…</small></span>
          </button>
          {orga && <>
            <div className="fe-sug">
              {espacesSuggeres(c.modulesParDefaut).map(m => (
                <button key={m} type="button" className="press" onClick={() => basculerModule(e, m)}>
                  <Icone nom={MODULES[m].icone} taille={15} />{MODULES[m].libelle}
                </button>
              ))}
              <button type="button" className="press" onClick={() => setFeuille('modules')}><Icone nom="plus" taille={15} />Autre</button>
            </div>
            <p className="fe-why">Suggérés pour « {c.libelle} ». Touche un espace pour l’ajouter ; aucun n’est obligatoire.</p>
          </>}
        </>
      ) : (
        <>
          {contenu && modules.includes('programme') && t >= debut && t <= fin && (
            <button type="button" className="fe-jj press" onClick={() => setJourJ(true)}>
              <Icone nom="sparkle" taille={22} />
              <span style={{ flex: 1 }}><b>C’est le jour J</b><small>L’étape en cours, la suivante et ce qu’il reste</small></span>
            </button>
          )}
          {action && (
            <button type="button" className="fe-next card press" onClick={() => navigate(`/agenda/evenement/${e.id}/checklist?date=${debut}`)}>
              <span className="fe-ck" aria-hidden="true" />
              <span style={{ flex: 1, minWidth: 0 }}>
                <small>Prochaine action{action.echeance ? ` · ${echeanceRelative(action.echeance, debut)}` : ''}</small>
                <b>{action.tache.titre}</b>
              </span>
              {action.echeance && <small>{F.short(action.echeance)}</small>}
            </button>
          )}

          <div className="sec">
            <h2>Organiser</h2>
            <button type="button" className="link" onClick={() => setFeuille('modules')}>Personnaliser</button>
          </div>
          <div className="bento">
            {modules.map(m => {
              const t2 = MODULES[m], k = contenu ? carteModule(m, contenu, e) : { lignes: [] }
              return (
                <button key={m} type="button" className="card bx press" onClick={() => navigate(`/agenda/evenement/${e.id}/${m}?date=${debut}`)}>
                  <span className="bh"><span className="mi" style={styleTeinte(t2.teinte)}><Icone nom={t2.icone} taille={17} /></span>{t2.libelle}</span>
                  {k.grand && <span className="big2">{k.grand}{k.sur && <span> {k.sur}</span>}</span>}
                  {k.photos && <span className="bph">{k.photos.map(p => <Vignette key={p} id={p} />)}</span>}
                  {k.etapes && <span className="bprog">{k.etapes.map((x, i) => <span key={i}><b>{x.heure}</b>{x.texte}</span>)}</span>}
                  {k.pourcent !== undefined && <span className="bar"><i style={{ width: `${k.pourcent}%` }} /></span>}
                  {k.lignes.map((l, i) => <small key={i}>{l}</small>)}
                </button>
              )
            })}
            <button type="button" className="bx bx-plus press" onClick={() => setFeuille('modules')}>
              <Icone nom="plus" taille={20} /><span>Ajouter un espace</span>
            </button>
          </div>

          {estPeriode(e) && <SectionSejour e={e} c={contenu} />}

          <div className="sec"><h2>Ajouter à cet événement</h2></div>
          <form className="fe-ajout" onSubmit={async x => {
            x.preventDefault()
            if (!route) return
            const r = { ...route, destination: dest ?? route.destination }
            // Le champ se vide tout de suite : on peut taper la suite pendant l'enregistrement
            setSaisie(''); setDest(null)
            const res = await ajouterDansEvenement(e, r, debut, occ)
            toast(res.nouveau ? `Ajouté dans « ${MODULES[r.destination].libelle} »` : 'Déjà dans la liste de courses', res.annuler)
          }}>
            <input value={saisie} onChange={x => { setSaisie(x.target.value); setDest(null) }} placeholder="Ex : Acheter des bougies" autoComplete="off" enterKeyHint="done" aria-label="Ajouter à cet événement" />
            <button className="press" disabled={!route}>Ajouter</button>
          </form>
          {route ? (
            <div className="fe-dest" role="radiogroup" aria-label="Ira dans">
              <span>Ira dans :</span>
              {DESTINATIONS.map(d => (
                <button key={d} type="button" role="radio" aria-checked={(dest ?? route.destination) === d} className={`press${(dest ?? route.destination) === d ? ' on' : ''}`} onClick={() => setDest(d)}>
                  {MODULES[d].libelle}
                </button>
              ))}
            </div>
          ) : <p className="fe-why">Essaie : « Envoyer les invitations », « Emporter les cadeaux », « 17h30 : piñata », « Idée : nappe dorée ».</p>}

          <div className="sec"><h2>Notes</h2></div>
          {zoneNotes}
        </>
      )}


      <div className="fe-copies">
        <button type="button" className="press" onClick={() => setCopie('copie')}><Icone nom="plus" taille={16} />Dupliquer</button>
        <button type="button" className="press" onClick={() => setCopie('modele')}><Icone nom="star" taille={16} />Enregistrer comme modèle</button>
      </div>
      {copie && <FeuilleCopie e={e} mode={copie} occurrence={occ} affichee={debut} fermer={() => setCopie(null)}
        ouvrir={(nid, d) => navigate(`/agenda/evenement/${nid}?date=${d}`)} />}
      {jourJ && contenu && <FeuilleJourJ c={contenu} jour={t} fermer={() => setJourJ(false)} />}
      {feuille === 'edition' && <FeuilleEdition e={e} occurrence={occ ? { affichee: debut, prevue: occ } : undefined}
        ouvrir={(nid, d) => navigate(`/agenda/evenement/${nid}?date=${d}`, { replace: true })} fermer={() => setFeuille(null)} apresSuppression={() => navigate('/agenda', { replace: true })} />}
      {feuille === 'modules' && <FeuilleModules e={e} contenu={contenu} fermer={() => setFeuille(null)} />}
    </Page>
  )
}

function Vignette({ id }: { id: string }) {
  const url = usePhoto(id, 'calendrier')
  return url ? <img src={url} alt="" loading="lazy" /> : null
}
