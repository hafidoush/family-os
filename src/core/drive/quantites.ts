/**
 * FAMILY OS — Conversion des quantités de la liste en nombre d'articles du drive
 * src/core/drive/quantites.ts
 *
 * « Lait 2 L » + article « Bouteille - 1L »  → 2 articles, sûr.
 * « Farine 1,5 kg » + article « 1kg »        → 2 articles proposés, à confirmer.
 * « Œufs 12 pièces » + article en litres     → impossible à calculer, à confirmer.
 *
 * Règle : en cas de doute, on ne devine pas en silence — on propose un nombre
 * et on demande à l'utilisateur (`doute: true`).
 */

/** Ce qu'on sait d'un article du drive pour convertir une quantité */
export interface Conditionnement {
  /** Libellé du format, ex. « les 6 briques de 1l - 6l » */
  format: string;
  /** Contenance d'un article dans `uniteMesure` */
  contenance?: number;
  uniteMesure?: string;
}

export interface ConversionQuantite {
  /** Nombre d'articles proposé (toujours ≥ 1) */
  articles: number;
  /** true → demander confirmation à l'utilisateur avant l'envoi */
  doute: boolean;
  /** Explication courte, affichée en cas de doute */
  raison?: string;
}

type Dimension = 'masse' | 'volume' | 'compte';

/** Unité → [dimension, facteur vers l'unité de base (g, ml, pièce)] */
function normaliserUnite(unite: string): string {
  return unite
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(s\)|s$/g, '')
    .trim();
}

/** « 2 boîtes », « 3 sachets » : on compte des contenants, pas des pièces */
function estUnContenant(unite?: string): boolean {
  return !!unite && !['piece', 'pce', 'pc', 'u', 'unite'].includes(normaliserUnite(unite));
}

function lireUnite(unite?: string): [Dimension, number] | null {
  if (!unite) return null;
  const u = normaliserUnite(unite);
  switch (u) {
    case 'g': case 'gr': case 'gramme': return ['masse', 1];
    case 'kg': case 'kilo': case 'kilogramme': return ['masse', 1000];
    case 'mg': return ['masse', 0.001];
    case 'ml': return ['volume', 1];
    case 'cl': return ['volume', 10];
    case 'dl': return ['volume', 100];
    case 'l': case 'litre': return ['volume', 1000];
    case 'piece': case 'pce': case 'pc': case 'u': case 'unite':
    case 'boite': case 'sachet': case 'bouteille': case 'barquette':
    case 'tranche': case 'pot': case 'paquet': case 'brique': case 'tube':
      return ['compte', 1];
    default: return null;
  }
}

/**
 * Nombre de pièces dans un article vendu en lot, lu dans son format :
 * « Bouteille - 6x1L » → 6, « les 6 briques de 1l - 6l » → 6,
 * « la boîte de 12 » → 12, « Pack de 4 » → 4. Sinon null.
 */
export function piecesParLot(format: string): number | null {
  const f = format.toLowerCase();
  const m =
    f.match(/(\d+)\s*x\s*\d/) ??
    f.match(/\bles\s+(\d+)\b/) ??
    f.match(/\bde\s+(\d+)\b(?!\s*(?:[,.]\d+\s*)?(?:g|gr|kg|mg|ml|cl|dl|l)\b)/);
  const n = m ? Number(m[1]) : NaN;
  return n > 1 ? n : null;
}

/** « Lot », « pack » sans nombre lisible */
function estUnLot(format: string): boolean {
  return piecesParLot(format) !== null || /\b(lot|pack)\b/i.test(format);
}

const TOLERANCE = 0.1; // 10 % : 1,05 L demandé pour 1 L vendu reste « 1 article »

export function convertirQuantite(
  quantite: number | undefined,
  unite: string | undefined,
  lien: Conditionnement,
): ConversionQuantite {
  // Pas de quantité dans la liste → 1 article, sans question.
  if (quantite === undefined || quantite === null || !(quantite > 0)) {
    return { articles: 1, doute: false };
  }

  const demande = lireUnite(unite);

  // Quantité sans unité (« 3 citrons ») ou en pièces/contenants (« 2 boîtes »)
  if (!demande || demande[0] === 'compte') {
    const parLot = estUnContenant(unite) ? null : piecesParLot(lien.format);
    if (parLot) {
      // « 12 œufs » + « la boîte de 12 » → 1 article ; « 8 yaourts » + lot de 4 → 2
      const ratio = quantite / parLot;
      const articles = Math.max(1, Math.ceil(ratio - 1e-9));
      const exact = Number.isInteger(quantite) && (ratio <= 1 || Number.isInteger(ratio));
      return exact
        ? { articles, doute: false }
        : {
            articles,
            doute: true,
            raison: `Liste : ${quantite}${unite ? ' ' + unite : ''}. Article vendu par ${parLot} (${lien.format}).`,
          };
    }
    const articles = Math.max(1, Math.ceil(quantite - 1e-9));
    // « 2 boîtes » + « la boîte de 12 » : une boîte = un article, pas de doute.
    // « 2 boîtes » + « lot de 3 boîtes » : on demande.
    const lot = estUnContenant(unite)
      ? /\d\s*x\s*\d|\b(lot|pack|les\s+\d+)\b/i.test(lien.format)
      : estUnLot(lien.format);
    if (lot) {
      return {
        articles,
        doute: true,
        raison: `Liste : ${quantite}${unite ? ' ' + unite : ''}. L'article du drive est un lot (${lien.format}).`,
      };
    }
    if (!Number.isInteger(quantite)) {
      return { articles, doute: true, raison: `Quantité non entière (${quantite}).` };
    }
    return { articles, doute: false };
  }

  const vendu = lireUnite(lien.uniteMesure);
  if (!vendu || vendu[0] !== demande[0] || !lien.contenance || !(lien.contenance > 0)) {
    return {
      articles: 1,
      doute: true,
      raison: `Impossible de comparer ${quantite} ${unite} avec « ${lien.format} ».`,
    };
  }

  const besoin = quantite * demande[1];
  const parArticle = lien.contenance * vendu[1];
  const ratio = besoin / parArticle;
  const arrondi = Math.round(ratio);

  // Assez proche d'un nombre entier d'articles
  if (arrondi >= 1 && Math.abs(ratio - arrondi) <= TOLERANCE * arrondi) {
    return { articles: arrondi, doute: false };
  }
  // Moins d'un article nécessaire → 1 article suffit
  if (ratio < 1) {
    return { articles: 1, doute: false };
  }
  // Entre deux : on propose l'arrondi supérieur et on demande
  const articles = Math.ceil(ratio);
  return {
    articles,
    doute: true,
    raison: `Liste : ${quantite} ${unite}. Article : ${lien.format}. ${articles} articles couvrent le besoin.`,
  };
}
