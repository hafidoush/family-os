/**
 * FAMILY OS — Paramètres › Données › Fusion des produits
 * Charge un plan de fusion validé, montre sa simulation sur les données du
 * moment, puis l'applique (instantané automatique avant, rien d'effacé).
 */

import { useRef, useState } from 'react';
import { appliquerPlanFusion, lirePlan, type PlanFusion, type ResultatFusion } from '../../core/produits/fusionProduits';
import { creerInstantane } from '../../core/backup/backupService';
import { pushRecord, setHooksSuppressed } from '../../core/sync/syncService';
import { ConfirmModal } from '../../shared/components/ui/ConfirmModal';

function Resume({ r }: { r: ResultatFusion }) {
  return (
    <ul className="param-card__desc" style={{ margin: '0 0 12px', paddingLeft: 18 }}>
      <li><strong>{r.fusions}</strong> produits fusionnés ({r.produitsAbsorbes} doublons mis à la corbeille)</li>
      <li><strong>{r.ingredients}</strong> ingrédients de recettes réattachés</li>
      <li><strong>{r.courses}</strong> articles de courses réattachés</li>
      <li><strong>{r.autresLiens}</strong> autres liens réattachés (préparations, matériel, imports)</li>
      <li><strong>{r.rayons}</strong> autres produits changent de rayon</li>
      <li><strong>{r.supprimes}</strong> produits d'essai mis à la corbeille</li>
      {r.recettesAvecProduitEnDouble.length > 0 && (
        <li>
          {r.recettesAvecProduitEnDouble.length} recette(s) auront, à cause de la fusion, le même produit sur deux lignes
          (non fusionnées, à vérifier) : {r.recettesAvecProduitEnDouble.slice(0, 8).join(', ')}
          {r.recettesAvecProduitEnDouble.length > 8 ? '…' : ''}
        </li>
      )}
      {r.ignores.length > 0 && (
        <li>
          {r.ignores.length} ligne(s) du plan ignorée(s) car le produit a changé depuis :{' '}
          {r.ignores.slice(0, 8).map(i => i.nom).join(', ')}{r.ignores.length > 8 ? '…' : ''}
        </li>
      )}
    </ul>
  );
}

export function SectionFusionProduits() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<PlanFusion | null>(null);
  const [simulation, setSimulation] = useState<ResultatFusion | null>(null);
  const [resultat, setResultat] = useState<ResultatFusion | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [message, setMessage] = useState('');

  async function onFichier(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    setMessage(''); setResultat(null); setSimulation(null); setPlan(null);
    setOccupe(true);
    try {
      const p = lirePlan(await file.text());
      setSimulation(await appliquerPlanFusion(p, { simulation: true }));
      setPlan(p);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setOccupe(false);
    }
  }

  async function appliquer() {
    if (!plan) return;
    setConfirmer(false);
    setOccupe(true);
    setMessage('Instantané de l\'appareil, puis fusion en cours…');
    try {
      await creerInstantane('avant fusion des produits');
      const r = await appliquerPlanFusion(plan, { simulation: false, suspendreSync: setHooksSuppressed, envoyer: pushRecord });
      setResultat(r);
      setSimulation(null);
      setPlan(null);
      setMessage(r.envoisEchoues
        ? `Fusion appliquée sur cet appareil. ${r.envoisEchoues} élément(s) n'ont pas pu être envoyés au cloud tout de suite ; la synchronisation réessaiera automatiquement.`
        : 'Fusion terminée. Les doublons sont dans la corbeille, restaurables 30 jours, et les modifications partent vers le cloud.');
    } catch (err) {
      setMessage(`Fusion annulée, rien n'a été modifié : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="param-card">
      <p className="param-card__title">Fusion des produits</p>
      <p className="param-card__desc">
        Charge le plan de fusion validé. L'app montre d'abord ce qu'elle va faire sur tes données actuelles ; rien n'est modifié avant ta confirmation.
      </p>
      <button className="param-btn-primary" onClick={() => fileRef.current?.click()} disabled={occupe}>
        {occupe && !plan ? 'Lecture…' : 'Choisir le plan de fusion'}
      </button>
      <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={onFichier} />

      {simulation && (
        <>
          <p className="param-card__desc" style={{ marginTop: 12 }}>Simulation sur tes données actuelles :</p>
          <Resume r={simulation} />
          <button className="param-btn-primary" onClick={() => setConfirmer(true)} disabled={occupe}>
            Appliquer la fusion
          </button>
        </>
      )}

      {resultat && <Resume r={resultat} />}
      {message && <p className="param-card__msg">{message}</p>}

      <ConfirmModal
        open={confirmer}
        title="Appliquer la fusion des produits ?"
        message="Un instantané de l'appareil est créé juste avant. Les doublons vont à la corbeille (restaurables 30 jours) ; les recettes gardent tous leurs ingrédients."
        confirmLabel="Appliquer"
        onConfirm={appliquer}
        onCancel={() => setConfirmer(false)}
      />
    </div>
  );
}
