/**
 * FAMILY OS — Paramètres › Données › Corbeille
 * Éléments supprimés depuis moins de 30 jours, restaurables d'un geste.
 */

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DUREE_CORBEILLE_JOURS, listerCorbeille, restaurer, type ElementCorbeille } from '../../core/db/corbeille';

const AFFICHES_MAX = 100;

function formatDate(d: Date): string {
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function SectionCorbeille() {
  const elements = useLiveQuery(() => listerCorbeille(), [], undefined);
  const [type, setType] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const types = useMemo(() => {
    const compte = new Map<string, { libelle: string; n: number }>();
    for (const e of elements ?? []) {
      const c = compte.get(e.table) ?? { libelle: e.typeLibelle, n: 0 };
      c.n++;
      compte.set(e.table, c);
    }
    return [...compte.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [elements]);

  const visibles = (elements ?? []).filter(e => !type || e.table === type);

  async function onRestaurer(e: ElementCorbeille) {
    await restaurer(e.table, e.id);
    setMessage(`« ${e.libelle} » est restauré.`);
  }

  return (
    <div className="param-card">
      <p className="param-card__title">Corbeille</p>
      <p className="param-card__desc">
        Les éléments supprimés restent ici {DUREE_CORBEILLE_JOURS} jours, sur tous tes appareils, et peuvent être restaurés.
      </p>

      {elements === undefined && <p className="param-card__desc">Chargement…</p>}
      {elements?.length === 0 && <p className="param-card__desc">La corbeille est vide.</p>}

      {!!elements?.length && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            <button
              className={`corbeille-filtre${type === null ? ' corbeille-filtre--actif' : ''}`}
              onClick={() => setType(null)}
            >
              Tout ({elements.length})
            </button>
            {types.map(([table, { libelle, n }]) => (
              <button
                key={table}
                className={`corbeille-filtre${type === table ? ' corbeille-filtre--actif' : ''}`}
                onClick={() => setType(type === table ? null : table)}
              >
                {libelle} ({n})
              </button>
            ))}
          </div>

          <ul className="param-list">
            {visibles.slice(0, AFFICHES_MAX).map(e => (
              <li key={`${e.table}:${e.id}`} className="param-item" style={{ cursor: 'default' }}>
                <div className="param-item__info">
                  <span className="param-item__name">{e.libelle}</span>
                  <span className="param-item__role">{e.typeLibelle} · supprimé le {formatDate(e.supprimeLe)}</span>
                </div>
                <button className="corbeille-restaurer" onClick={() => onRestaurer(e)}>Restaurer</button>
              </li>
            ))}
          </ul>
          {visibles.length > AFFICHES_MAX && (
            <p className="param-card__desc">
              {visibles.length - AFFICHES_MAX} autres éléments ; choisis un type ci-dessus pour les voir.
            </p>
          )}
        </>
      )}

      {message && <p className="param-card__msg">{message}</p>}
    </div>
  );
}
