/**
 * FAMILY OS — Paramètres › Synchronisation › Conflits
 * Versions refusées par le cloud parce qu'elles étaient plus anciennes que la
 * version déjà enregistrée. Rien n'est perdu : on peut réappliquer la version
 * refusée, ou l'ignorer.
 */

import { useEffect, useState } from 'react';
import { differences, listerConflits, marquerConflitVu, reappliquerVersionRefusee, type Conflit } from '../../core/sync/conflits';
import { TABLES_CORBEILLE } from '../../core/db/corbeille';

function libelle(c: Conflit): string {
  const d = c.donnees_refusees ?? c.donnees_gardees ?? {};
  for (const champ of ['nom', 'titre', 'prenom', 'label', 'contenu']) {
    const v = d[champ];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return c.record_id;
}

function quand(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '?';
}

function court(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s === undefined ? '—' : s.length > 60 ? `${s.slice(0, 57)}…` : s;
}

export function SectionConflits() {
  const [conflits, setConflits] = useState<Conflit[] | null>(null);
  const [disponible, setDisponible] = useState(true);
  const [message, setMessage] = useState('');

  async function charger() {
    const r = await listerConflits();
    setConflits(r.conflits);
    setDisponible(r.disponible);
  }
  useEffect(() => { charger(); }, []);

  async function agir(c: Conflit, reappliquer: boolean) {
    try {
      if (reappliquer) await reappliquerVersionRefusee(c);
      else await marquerConflitVu(c.id);
      setMessage(reappliquer ? `La version refusée de « ${libelle(c)} » est réappliquée.` : `Conflit sur « ${libelle(c)} » ignoré.`);
      await charger();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="param-card">
      <p className="param-card__title">Conflits</p>
      <p className="param-card__desc">
        Quand un appareil envoie une version plus ancienne que celle du cloud, elle est refusée et notée ici : rien n'est perdu sans que tu le saches.
      </p>
      {!disponible && <p className="param-card__desc">Le journal n'est pas encore installé dans le cloud.</p>}
      {disponible && conflits?.length === 0 && <p className="param-card__desc">Aucun conflit.</p>}
      {!!conflits?.length && (
        <ul className="param-list">
          {conflits.map(c => (
            <li key={c.id} className="param-item" style={{ cursor: 'default', flexDirection: 'column', alignItems: 'stretch' }}>
              <span className="param-item__name">{libelle(c)}</span>
              <span className="param-item__role">
                {TABLES_CORBEILLE[tableLabel(c)] ?? c.table_name} · version du {quand(c.date_refusee)}{c.appareil ? ` (${c.appareil.slice(0, 15)})` : ''} refusée, celle du {quand(c.date_gardee)} est gardée
              </span>
              {differences(c).slice(0, 4).map(d => (
                <span key={d.champ} className="param-item__role">
                  {d.champ} : refusé « {court(d.refuse)} », gardé « {court(d.garde)} »
                </span>
              ))}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button className="corbeille-restaurer" onClick={() => agir(c, true)}>Garder la version refusée</button>
                <button className="corbeille-restaurer" onClick={() => agir(c, false)}>Ignorer</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {message && <p className="param-card__msg">{message}</p>}
    </div>
  );
}

/** Nom de table locale (pour le libellé du type) à partir du nom Supabase. */
function tableLabel(c: Conflit): string {
  return c.table_name.replace(/_([a-z])/g, (_, l: string) => l.toUpperCase());
}
