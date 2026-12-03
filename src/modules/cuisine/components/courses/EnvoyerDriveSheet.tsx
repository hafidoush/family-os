/**
 * FAMILY OS — Envoyer la liste au panier Intermarché Drive
 * Écran de confirmation rapide : les articles non cochés, les basiques du
 * placard décochés d'office (choix retenu), puis un seul bouton « Envoyer ».
 * Intermarché s'ouvre et le relais remplit le panier. Rien n'est commandé
 * ni payé : on vérifie, on choisit le créneau et on paie sur le site.
 */

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { chargerLignesEnvoi, retenirChoix } from '../../../../core/drive/driveService';
import { construireEnvoi, urlEnvoi, type LigneEnvoi } from '../../../../core/drive/envoiDrive';
import './EnvoyerDriveSheet.css';

interface Props {
  onClose: () => void;
}

function adresseRetour(): string {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/courses`;
}

function dateCourte(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function detailListe(l: LigneEnvoi): string | null {
  if (l.quantite === undefined && !l.unite) return null;
  return [l.quantite, l.unite].filter((x) => x !== undefined && x !== '').join(' ');
}

export function EnvoyerDriveSheet({ onClose }: Props) {
  const [lignes, setLignes] = useState<LigneEnvoi[] | null>(null);
  const [etape, setEtape] = useState<'choix' | 'ouvert'>('choix');
  const [url, setUrl] = useState('');

  useEffect(() => {
    chargerLignesEnvoi().then(setLignes).catch(() => setLignes([]));
  }, []);

  const choisies = useMemo(() => (lignes ?? []).filter((l) => l.coche), [lignes]);
  const aChoisir = choisies.filter((l) => !l.lien).length;

  const basculer = (id: string) =>
    setLignes((ls) => ls?.map((l) => (l.coursesItemId === id ? { ...l, coche: !l.coche } : l)) ?? null);

  const changerNombre = (id: string, delta: number) =>
    setLignes(
      (ls) =>
        ls?.map((l) =>
          l.coursesItemId === id ? { ...l, articles: Math.max(1, Math.min(99, l.articles + delta)), doute: false } : l,
        ) ?? null,
    );

  const envoyer = async () => {
    if (!lignes || choisies.length === 0) return;
    await retenirChoix(lignes).catch(() => undefined);
    const adresse = urlEnvoi(construireEnvoi(lignes, adresseRetour()));
    setUrl(adresse);
    setEtape('ouvert');
    const fenetre = window.open(adresse, '_blank');
    if (!fenetre) window.location.href = adresse;
  };

  // Rendu au niveau de la page : la feuille reste collée au bas de l'écran
  return createPortal(
    <div className="ed-overlay" onClick={onClose}>
      <div className="ed-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Envoyer au drive">
        <div className="ed-handle" />
        <div className="ed-header">
          <button className="ed-close" onClick={onClose} aria-label="Fermer">×</button>
          <span className="ed-header__title">Envoyer au drive Intermarché</span>
        </div>

        {etape === 'choix' && (
          <>
            <div className="ed-body">
              {lignes === null && <p className="ed-info">Préparation de la liste…</p>}
              {lignes?.length === 0 && (
                <p className="ed-info">Il n'y a aucun article à acheter dans la liste.</p>
              )}
              {lignes && lignes.length > 0 && (
                <>
                  <p className="ed-info">
                    Décoche ce que tu as déjà. Les basiques du placard sont décochés d'office, et ton choix est retenu.
                  </p>
                  <ul className="ed-lignes">
                    {lignes.map((l) => {
                      const detail = detailListe(l);
                      return (
                        <li key={l.coursesItemId} className={`ed-ligne ${l.coche ? '' : 'ed-ligne--off'}`}>
                          <button
                            className={`ed-case ${l.coche ? 'ed-case--on' : ''}`}
                            onClick={() => basculer(l.coursesItemId)}
                            aria-pressed={l.coche}
                            aria-label={l.coche ? `Ne pas envoyer ${l.nom}` : `Envoyer ${l.nom}`}
                          >
                            <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                              <path d="M2.5 7L5.5 10L11.5 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>
                          <div className="ed-ligne__texte" onClick={() => basculer(l.coursesItemId)}>
                            <span className="ed-ligne__nom">
                              {l.nom}
                              {detail && <span className="ed-ligne__qte"> · {detail}</span>}
                            </span>
                            <span className="ed-ligne__sous">
                              {l.dejaAuPanier
                                ? `Déjà mis au panier le ${dateCourte(l.dejaAuPanier.le)}`
                                : l.lien
                                  ? `${l.lien.libelle}${l.lien.conditionnement ? ` · ${l.lien.conditionnement}` : ''}`
                                  : l.basique && !l.coche
                                    ? 'Basique du placard'
                                    : 'À choisir une fois sur Intermarché, le nombre sera calculé ensuite'}
                            </span>
                            {l.coche && l.doute && l.raison && <span className="ed-ligne__doute">À vérifier : {l.raison}</span>}
                          </div>
                          {l.coche && l.lien && (
                            <div className="ed-nombre" aria-label={`${l.articles} article${l.articles > 1 ? 's' : ''}`}>
                              <button onClick={() => changerNombre(l.coursesItemId, -1)} aria-label="Un de moins" disabled={l.articles <= 1}>−</button>
                              <span>{l.articles}</span>
                              <button onClick={() => changerNombre(l.coursesItemId, 1)} aria-label="Un de plus">+</button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
            <div className="ed-footer">
              <button className="ed-btn ed-btn--primary" onClick={envoyer} disabled={choisies.length === 0}>
                Envoyer {choisies.length} produit{choisies.length > 1 ? 's' : ''}
              </button>
              <p className="ed-note">
                {aChoisir > 0 && `${aChoisir} produit${aChoisir > 1 ? 's' : ''} à choisir une seule fois parmi 3 propositions. `}
                Rien n'est commandé ni payé : tu vérifies le panier, choisis le créneau et paies sur le site.
              </p>
            </div>
          </>
        )}

        {etape === 'ouvert' && (
          <>
            <div className="ed-body">
              <p className="ed-info ed-info--fort">Intermarché s'est ouvert dans un autre onglet.</p>
              <p className="ed-info">
                Le panneau Family OS apparaît en haut de la page : touche « Remplir mon panier ». À la fin, touche
                « Revenir à Family OS » pour voir ici ce qui a été ajouté.
              </p>
              <p className="ed-info">
                Le panneau n'apparaît pas ? Le relais n'est pas encore installé sur cet appareil :{' '}
                <a href={`${import.meta.env.BASE_URL}drive/`} target="_blank" rel="noreferrer">voir comment l'installer</a>.
              </p>
            </div>
            <div className="ed-footer">
              <a className="ed-btn ed-btn--primary" href={url} target="_blank" rel="noreferrer">Rouvrir Intermarché</a>
              <button className="ed-btn ed-btn--ghost" onClick={onClose}>Fermer</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
