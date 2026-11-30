/**
 * FAMILY OS — Paramètres › Données › Sauvegarde
 * Sauvegarde complète (appareil et cloud), vérification par empreintes,
 * restauration « fusion » qui n'efface jamais rien.
 */

import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/db/database';
import { supabase } from '../../core/supabase/client';
import { TABLE_MAP, pushRecord, setHooksSuppressed } from '../../core/sync/syncService';
import { backupFileName, parseBackupText, verifyBackupFile, type ParsedBackup } from '../../core/backup/backupFormat';
import {
  appliquerFusion, creerInstantane, essaiRestauration, exportLocal, listerInstantanes,
  lireInstantane, planifierFusion, telecharger, type PlanTable,
} from '../../core/backup/backupService';
import { exportCloud } from '../../core/backup/cloudBackup';
import { ConfirmModal } from '../../shared/components/ui/ConfirmModal';

type Mode = 'verifier' | 'restaurer';

function total(backupTables: Record<string, { count: number }>): number {
  return Object.values(backupTables).reduce((s, t) => s + t.count, 0);
}

function formatTaille(caracteres: number): string {
  return caracteres > 1_000_000 ? `${(caracteres / 1_000_000).toFixed(1)} Mo` : `${Math.round(caracteres / 1000)} Ko`;
}

/** Vérifie un fichier : empreintes du fichier puis restauration d'essai dans une base à part. */
async function verifier(parsed: ParsedBackup): Promise<{ ok: boolean; texte: string }> {
  const problemes: string[] = [];
  if (parsed.kind === 'backup') {
    for (const v of await verifyBackupFile(parsed.file)) {
      if (!v.empreinteOk) problemes.push(`${v.table} : contenu modifié ou incomplet (${v.trouve}/${v.attendu})`);
    }
  }
  const essai = await essaiRestauration(parsed);
  for (const r of essai) {
    if (!r.empreinteIdentique) problemes.push(`${r.table} : différence après restauration d'essai`);
  }
  const lignes = essai.reduce((s, r) => s + r.lignes, 0);
  const prefixe = parsed.kind === 'legacy' ? 'Ancien format, sans empreintes. ' : '';
  if (problemes.length) {
    return { ok: false, texte: `${prefixe}${problemes.length} problème(s) : ${problemes.slice(0, 5).join(' · ')}` };
  }
  return { ok: true, texte: `${prefixe}${essai.length} tables et ${lignes} éléments vérifiés, aucune différence.` };
}

export function SectionSauvegarde() {
  const [occupe, setOccupe] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [mode, setMode] = useState<Mode>('verifier');
  const [plan, setPlan] = useState<PlanTable[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const instantanes = useLiveQuery(() => listerInstantanes(), [], []);

  async function sauvegarderAppareil() {
    setOccupe('appareil');
    setMessage('');
    try {
      const backup = await exportLocal();
      telecharger(backupFileName('appareil'), JSON.stringify(backup));
      localStorage.setItem('family_os_last_export_reminder', String(Date.now()));
      setMessage(`Sauvegarde de l'appareil téléchargée : ${Object.keys(backup.tables).length} tables, ${total(backup.tables)} éléments.`);
    } catch (err) {
      setMessage(`La sauvegarde a échoué : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setOccupe(null);
    }
  }

  async function sauvegarderCloud() {
    setOccupe('cloud');
    setMessage('');
    try {
      const { backup, resume } = await exportCloud(supabase, TABLE_MAP);
      telecharger(backupFileName('cloud'), JSON.stringify(backup));
      const supprimees = resume.reduce((s, r) => s + r.supprimees, 0);
      setMessage(`Sauvegarde du cloud téléchargée : ${total(backup.tables)} éléments, dont ${supprimees} marqués supprimés.`);
    } catch (err) {
      setMessage(`La sauvegarde du cloud a échoué : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setOccupe(null);
    }
  }

  function choisirFichier(m: Mode) {
    setMode(m);
    setMessage('');
    fileRef.current?.click();
  }

  async function onFichier(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    setOccupe(mode);
    try {
      const parsed = parseBackupText(await file.text());
      const verification = await verifier(parsed);
      if (mode === 'verifier' || !verification.ok) {
        setMessage(mode === 'restaurer' ? `Restauration bloquée. ${verification.texte}` : verification.texte);
        return;
      }
      setPlan(await planifierFusion(parsed));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setOccupe(null);
    }
  }

  async function restaurer() {
    if (!plan) return;
    const p = plan;
    setPlan(null);
    setOccupe('restaurer');
    try {
      await creerInstantane('avant restauration');
      const n = await appliquerFusion(p, {
        suspendreSync: setHooksSuppressed,
        envoyer: pushRecord,
      });
      setMessage(`Restauration terminée : ${n} éléments ajoutés ou mis à jour. Rien n'a été effacé.`);
    } catch (err) {
      setMessage(`Restauration annulée : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setOccupe(null);
    }
  }

  async function telechargerInstantane(id: string, date: Date) {
    const contenu = await lireInstantane(id);
    if (contenu) telecharger(`family-os-instantane-${new Date(date).toISOString().slice(0, 10)}.json`, contenu);
  }

  const ajouts = plan?.reduce((s, t) => s + t.ajouts.length, 0) ?? 0;
  const remplacements = plan?.reduce((s, t) => s + t.remplacements.length, 0) ?? 0;
  const ignores = plan?.reduce((s, t) => s + t.ignores, 0) ?? 0;

  return (
    <>
      <div className="param-card">
        <p className="param-card__title">Sauvegarde complète</p>
        <p className="param-card__desc">
          Toutes les données de cet appareil, ou tout ce qui est dans le cloud, y compris les éléments supprimés.
          Chaque table est accompagnée d'une empreinte de contrôle.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="param-btn-primary" onClick={sauvegarderAppareil} disabled={!!occupe}>
            {occupe === 'appareil' ? 'Sauvegarde…' : 'Sauvegarder cet appareil'}
          </button>
          <button className="param-btn-primary" onClick={sauvegarderCloud} disabled={!!occupe}>
            {occupe === 'cloud' ? 'Sauvegarde…' : 'Sauvegarder le cloud'}
          </button>
        </div>
      </div>

      <div className="param-card">
        <p className="param-card__title">Vérifier ou restaurer</p>
        <p className="param-card__desc">
          La vérification restaure le fichier dans une base à part et compare les empreintes : tes données ne sont pas touchées.
          La restauration ajoute ce qui manque et remplace seulement ce qui est plus ancien. Elle n'efface jamais rien.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="param-btn-primary" onClick={() => choisirFichier('verifier')} disabled={!!occupe}>
            {occupe === 'verifier' ? 'Vérification…' : 'Vérifier une sauvegarde'}
          </button>
          <button className="param-btn-primary" onClick={() => choisirFichier('restaurer')} disabled={!!occupe}>
            {occupe === 'restaurer' ? 'Restauration…' : 'Restaurer une sauvegarde'}
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={onFichier} />
        {message && <p className="param-card__msg">{message}</p>}
      </div>

      <div className="param-card">
        <p className="param-card__title">Instantanés automatiques</p>
        <p className="param-card__desc">Créés avant chaque restauration ou migration. Les 3 derniers sont gardés sur cet appareil.</p>
        {instantanes.length === 0 ? (
          <p className="param-card__desc">Aucun instantané pour l'instant.</p>
        ) : (
          <ul className="param-list">
            {instantanes.map(s => (
              <li key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span>{new Date(s.date).toLocaleString('fr-FR')} · {s.motif} · {formatTaille(s.taille)}</span>
                <button className="param-btn-primary" onClick={() => telechargerInstantane(s.id, s.date)}>Télécharger</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal
        open={!!plan}
        title="Restaurer cette sauvegarde ?"
        message={`${ajouts} éléments ajoutés, ${remplacements} remplacés par une version plus récente, ${ignores} ignorés car déjà à jour. Rien ne sera effacé, et un instantané de l'appareil est créé juste avant.`}
        confirmLabel="Restaurer"
        onConfirm={restaurer}
        onCancel={() => setPlan(null)}
      />
    </>
  );
}
