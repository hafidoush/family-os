/**
 * FAMILY OS — Journal du dernier envoi au drive, affiché dans Courses
 * « 18 ajoutés au panier · 3 à relier · 1 indisponible », le détail, le lien
 * vers le panier et un bouton pour relier ce qui ne l'a pas été.
 */

import { useState } from 'react';
import type { JournalDrive as Journal } from '../../../../core/drive/envoiDrive';

interface Props {
  journal: Journal;
  onRelier: () => void;
  onFermer: () => void;
}

const LIBELLES: Record<Journal['details'][number]['statut'], string> = {
  ajoute: 'ajouté',
  a_relier: 'à relier',
  indisponible: 'indisponible',
  erreur: 'erreur',
};

function quand(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function JournalDrive({ journal, onRelier, onFermer }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  return (
    <section className="drive-journal" aria-label="Dernier envoi au drive">
      <div className="drive-journal__titre">
        <span>Dernier envoi au drive</span>
        <span className="drive-journal__date">{quand(journal.le)}</span>
      </div>
      <div className="drive-journal__compteurs">
        <span>{pluriel(journal.ajoutes, 'ajouté')} au panier</span>
        {journal.aRelier > 0 && <span>{journal.aRelier} à relier</span>}
        {journal.indisponibles > 0 && <span>{pluriel(journal.indisponibles, 'indisponible')}</span>}
        {journal.erreurs > 0 && <span>{pluriel(journal.erreurs, 'erreur')}</span>}
      </div>
      {journal.arret && <div className="drive-journal__arret">Arrêté avant la fin : {journal.arret}</div>}
      <div className="drive-journal__actions">
        {journal.aRelier > 0 && <button onClick={onRelier}>Relier les {journal.aRelier}</button>}
        <a href="https://www.intermarche.com/commandes/panier" target="_blank" rel="noreferrer">Ouvrir le panier</a>
        <button onClick={() => setOuvert((o) => !o)}>{ouvert ? 'Masquer le détail' : 'Voir le détail'}</button>
        <button onClick={onFermer}>Effacer</button>
      </div>
      {ouvert && (
        <ul className="drive-journal__details">
          {journal.details.map((d) => (
            <li key={d.id}>
              {d.nom} <span>— {LIBELLES[d.statut]}{d.quantite ? ` × ${d.quantite}` : ''}{d.message ? ` (${d.message})` : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
