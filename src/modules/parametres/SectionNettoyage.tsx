/**
 * FAMILY OS — Paramètres › Données › Nettoyage des doublons (étape 6)
 * Montre ce qui serait nettoyé sur les données actuelles, puis l'applique
 * (instantané automatique avant, tout à la corbeille, liens réattachés).
 */

import { useState } from 'react';
import { nettoyerDoublons, type ResultatNettoyage } from '../../core/db/nettoyage';
import { creerInstantane } from '../../core/backup/backupService';
import { pushRecord, setHooksSuppressed } from '../../core/sync/syncService';
import { ConfirmModal } from '../../shared/components/ui/ConfirmModal';

function total(r: ResultatNettoyage): number {
  return r.anniversaires + r.pieces + r.tachesEnDouble + r.ingredientsEnDouble + r.ingredientsOrphelins;
}

function Resume({ r }: { r: ResultatNettoyage }) {
  return (
    <ul className="param-card__desc" style={{ margin: '0 0 12px', paddingLeft: 18 }}>
      <li><strong>{r.anniversaires}</strong> anniversaires en double</li>
      <li><strong>{r.pieces}</strong> pièces en double ({r.tachesReattachees} tâches et {r.projetsReattaches} projets réattachés)</li>
      <li><strong>{r.tachesEnDouble}</strong> tâches de ménage en double</li>
      <li><strong>{r.ingredientsEnDouble}</strong> lignes d'ingrédients identiques, dans {r.recettesConcernees} recettes</li>
      <li><strong>{r.ingredientsOrphelins}</strong> ingrédients de recettes qui n'existent plus</li>
    </ul>
  );
}

export function SectionNettoyage() {
  const [simulation, setSimulation] = useState<ResultatNettoyage | null>(null);
  const [resultat, setResultat] = useState<ResultatNettoyage | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [message, setMessage] = useState('');

  async function simuler() {
    setOccupe(true); setMessage(''); setResultat(null);
    try {
      setSimulation(await nettoyerDoublons({ simulation: true }));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setOccupe(false);
    }
  }

  async function appliquer() {
    setConfirmer(false);
    setOccupe(true);
    setMessage('Instantané de l\'appareil, puis nettoyage en cours…');
    try {
      await creerInstantane('avant nettoyage des doublons');
      const r = await nettoyerDoublons({ simulation: false, suspendreSync: setHooksSuppressed, envoyer: pushRecord });
      setResultat(r);
      setSimulation(null);
      setMessage(r.envoisEchoues
        ? `Nettoyage appliqué sur cet appareil. ${r.envoisEchoues} élément(s) n'ont pas pu être envoyés au cloud tout de suite ; la synchronisation réessaiera automatiquement.`
        : 'Nettoyage terminé. Tout ce qui a été retiré est dans la corbeille, restaurable 30 jours, et les modifications partent vers le cloud.');
    } catch (err) {
      setMessage(`Nettoyage annulé, rien n'a été modifié : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="param-card">
      <p className="param-card__title">Nettoyage des doublons</p>
      <p className="param-card__desc">
        Anniversaires, pièces, tâches de ménage et ingrédients en double. L'app montre d'abord ce qu'elle ferait ; rien n'est modifié avant ta confirmation.
      </p>
      <button className="param-btn-primary" onClick={simuler} disabled={occupe}>
        {occupe && !simulation ? 'Calcul…' : 'Voir ce qui serait nettoyé'}
      </button>

      {simulation && (
        <>
          <p className="param-card__desc" style={{ marginTop: 12 }}>Simulation sur tes données actuelles (rien n'est encore modifié) :</p>
          <Resume r={simulation} />
          {total(simulation) > 0
            ? <button className="param-btn-primary" onClick={() => setConfirmer(true)} disabled={occupe}>Appliquer le nettoyage</button>
            : <p className="param-card__desc">Aucun doublon à nettoyer.</p>}
        </>
      )}

      {resultat && <Resume r={resultat} />}
      {message && <p className="param-card__msg">{message}</p>}

      <ConfirmModal
        open={confirmer}
        title="Appliquer le nettoyage ?"
        message="Un instantané de l'appareil est créé juste avant. Tout ce qui est retiré va à la corbeille (restaurable 30 jours) ; les tâches et projets sont réattachés aux pièces gardées."
        confirmLabel="Appliquer"
        onConfirm={appliquer}
        onCancel={() => setConfirmer(false)}
      />
    </div>
  );
}
