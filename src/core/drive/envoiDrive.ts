/**
 * FAMILY OS — Envoi de la liste de courses au panier Intermarché Drive
 * src/core/drive/envoiDrive.ts
 *
 * Fonctions pures (aucun accès à la base) :
 *  - quelles lignes proposer, cochées ou non (basiques du placard décochés) ;
 *  - le paquet envoyé au relais Intermarché (dans l'adresse, après « # » :
 *    cette partie n'est jamais transmise à un serveur) ;
 *  - la lecture du compte rendu que le relais renvoie à Family OS.
 *
 * Le relais (extension Chrome / Userscripts) ne fait que remplir le panier :
 * jamais de créneau, de commande ni de paiement.
 */

import type { CoursesItem, LienIntermarche, Produit } from '@shared/types';
import { convertirQuantite } from './quantites';

export const MAGASIN_INTERMARCHE = '01197'; // Décines-Charpieu
export const URL_INTERMARCHE = 'https://www.intermarche.com/';
export const CLE_ENVOI = 'familyos-drive';

// ─── Basiques du placard ─────────────────────────────────────────────────────

/** Ce qu'on a presque toujours à la maison : décoché d'office (choix modifiable et retenu). */
const BASIQUES_PLACARD = [
  'sel', 'gros sel', 'fleur de sel', 'poivre', 'huile', 'huile d olive', 'huile de tournesol',
  'vinaigre', 'vinaigre balsamique', 'sucre', 'sucre en poudre', 'farine', 'levure',
  'levure chimique', 'bicarbonate', 'eau', 'cumin', 'curcuma', 'paprika', 'cannelle',
  'gingembre en poudre', 'ras el hanout', 'herbes de provence', 'thym', 'laurier',
  'origan', 'piment', 'piment d espelette', 'curry', 'muscade', 'noix de muscade',
  'coriandre en poudre', 'cube de bouillon', 'bouillon', 'maizena', 'fecule', 'moutarde',
  'concentre de tomate', 'ail en poudre', 'oignon en poudre', 'sauce soja', 'miel',
  'extrait de vanille', 'sucre vanille', 'safran', 'epices', 'cardamome', 'clou de girofle',
];

export function normaliserNomCourse(nom: string): string {
  return nom
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BASIQUES = new Set(BASIQUES_PLACARD);

export function estBasiquePlacard(nom: string): boolean {
  const n = normaliserNomCourse(nom);
  if (BASIQUES.has(n)) return true;
  // « sel fin », « huile d'olive vierge extra », « poivre noir moulu »…
  const premier = n.split(' ')[0];
  return ['sel', 'poivre', 'huile', 'vinaigre', 'epices'].includes(premier);
}

// ─── Lignes de l'écran de confirmation ───────────────────────────────────────

export interface LigneEnvoi {
  coursesItemId: string;
  produitId?: string;
  nom: string;
  quantite?: number;
  unite?: string;
  /** Nombre d'articles à mettre au panier (modifiable à l'écran) */
  articles: number;
  /** true → le calcul du nombre d'articles est à vérifier */
  doute: boolean;
  raison?: string;
  lien?: LienIntermarche;
  basique: boolean;
  /** Proposée cochée à l'écran */
  coche: boolean;
  /** Déjà mise au panier lors d'un envoi précédent */
  dejaAuPanier?: { le: string; quantite: number };
}

function nomDeLigne(item: CoursesItem, produit?: Produit): string {
  return (item.nom || produit?.nom || 'Article').trim();
}

/**
 * Les articles non cochés de la liste, prêts pour l'écran de confirmation.
 * Ordre : à envoyer d'abord, puis décochés (basiques, déjà au panier).
 */
export function preparerLignes(
  items: CoursesItem[],
  produits: Map<string, Produit>,
  aujourdhui: string = new Date().toISOString().slice(0, 10),
): LigneEnvoi[] {
  const lignes = items
    .filter((i) => !i.coche && !i.archive && !i.deletedAt)
    .filter((i) => !i.activerLe || i.activerLe <= aujourdhui)
    .map((item): LigneEnvoi => {
      const produit = item.produit ? produits.get(item.produit) : undefined;
      const nom = nomDeLigne(item, produit);
      const lien = produit?.intermarche;
      const conv = lien
        ? convertirQuantite(item.quantite, item.unite, {
            format: lien.conditionnement ?? '',
            contenance: lien.contenance,
            uniteMesure: lien.uniteMesure,
          })
        : null;
      const basique = estBasiquePlacard(nom);
      // Choix retenu sur le produit > basique du placard > coché
      const voulu = produit?.envoiDrive ?? !basique;
      return {
        coursesItemId: item.id,
        produitId: produit?.id,
        nom,
        quantite: item.quantite,
        unite: item.unite,
        articles: conv?.articles ?? articlesSansLien(item.quantite, item.unite),
        doute: conv?.doute ?? false,
        raison: conv?.raison,
        lien,
        basique,
        coche: voulu && !item.auPanierDrive,
        dejaAuPanier: item.auPanierDrive,
      };
    });
  return lignes.sort((a, b) => Number(b.coche) - Number(a.coche) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Sans produit relié : « 3 citrons » → 3 ; « 500 g » → 1 (le relais recalcule après le choix). */
function articlesSansLien(quantite?: number, unite?: string): number {
  if (!quantite || !(quantite > 0)) return 1;
  if (!unite) return Math.max(1, Math.min(99, Math.ceil(quantite)));
  return 1;
}

// ─── Paquet envoyé au relais ─────────────────────────────────────────────────

export interface ArticleEnvoye {
  id: string; // CoursesItem.id
  nom: string;
  articles: number;
  quantite?: number;
  unite?: string;
  /** Article Intermarché déjà choisi : ajout direct, sans question */
  itemId?: string;
  libelle?: string;
}

export interface EnvoiDrive {
  v: 1;
  /** Identifiant de l'envoi (date ISO) */
  cree: string;
  magasin: string;
  /** Adresse de Family OS où revenir avec le compte rendu */
  retour: string;
  articles: ArticleEnvoye[];
}

export function construireEnvoi(lignes: LigneEnvoi[], retour: string, maintenant = new Date()): EnvoiDrive {
  return {
    v: 1,
    cree: maintenant.toISOString(),
    magasin: MAGASIN_INTERMARCHE,
    retour,
    articles: lignes
      .filter((l) => l.coche)
      .map((l) => ({
        id: l.coursesItemId,
        nom: l.nom,
        articles: Math.max(1, Math.min(99, Math.round(l.articles))),
        ...(l.quantite !== undefined ? { quantite: l.quantite } : {}),
        ...(l.unite ? { unite: l.unite } : {}),
        ...(l.lien ? { itemId: l.lien.itemId, libelle: l.lien.libelle } : {}),
      })),
  };
}

export function encoderPaquet(valeur: unknown): string {
  const octets = new TextEncoder().encode(JSON.stringify(valeur));
  let binaire = '';
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decoderPaquet(texte: string): unknown {
  const b64 = texte.replace(/-/g, '+').replace(/_/g, '/');
  const binaire = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(octets));
}

export function urlEnvoi(envoi: EnvoiDrive): string {
  return `${URL_INTERMARCHE}#${CLE_ENVOI}=${encoderPaquet(envoi)}`;
}

// ─── Compte rendu renvoyé par le relais ──────────────────────────────────────

export type StatutArticle = 'ajoute' | 'indisponible' | 'a_relier' | 'erreur';

export interface ResultatArticle {
  id: string; // CoursesItem.id
  statut: StatutArticle;
  quantite?: number; // articles mis au panier
  message?: string;
  /** Article choisi parmi les propositions (à retenir sur le produit) */
  lien?: Omit<LienIntermarche, 'magasin' | 'relieLe'>;
}

export interface RetourDrive {
  v: 1;
  envoi: string; // EnvoiDrive.cree
  magasin: string;
  fini: string; // ISO
  /** Arrêt avant la fin (vérification anti-robot, connexion perdue…) */
  arret?: string;
  resultats: ResultatArticle[];
}

const STATUTS: StatutArticle[] = ['ajoute', 'indisponible', 'a_relier', 'erreur'];

function texte(v: unknown, max = 300): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v.slice(0, max) : undefined;
}

function nombre(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/** Lit le compte rendu sans lui faire confiance : tout champ inattendu est ignoré. */
export function lireRetour(brut: unknown): RetourDrive | null {
  if (!brut || typeof brut !== 'object') return null;
  const r = brut as Record<string, unknown>;
  if (r.v !== 1 || !Array.isArray(r.resultats)) return null;
  const envoi = texte(r.envoi, 40);
  if (!envoi) return null;
  const resultats: ResultatArticle[] = [];
  for (const x of r.resultats.slice(0, 300)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const id = texte(o.id, 80);
    const statut = STATUTS.find((s) => s === o.statut);
    if (!id || !statut) continue;
    const res: ResultatArticle = { id, statut };
    const q = nombre(o.quantite);
    if (q !== undefined) res.quantite = Math.max(0, Math.min(99, Math.round(q)));
    const m = texte(o.message);
    if (m) res.message = m;
    if (o.lien && typeof o.lien === 'object') {
      const l = o.lien as Record<string, unknown>;
      const itemId = texte(l.itemId, 40);
      const libelle = texte(l.libelle, 200);
      if (itemId && /^[0-9A-Za-z_-]+$/.test(itemId) && libelle) {
        const um = l.uniteMesure === 'g' || l.uniteMesure === 'ml' ? l.uniteMesure : undefined;
        const image = texte(l.image, 500);
        res.lien = {
          itemId,
          libelle,
          marque: texte(l.marque, 120),
          conditionnement: texte(l.conditionnement, 160),
          contenance: nombre(l.contenance),
          uniteMesure: um,
          image: image && /^https:\/\//.test(image) ? image : undefined,
          prix: nombre(l.prix),
        };
      }
    }
    resultats.push(res);
  }
  return {
    v: 1,
    envoi,
    magasin: texte(r.magasin, 10) ?? MAGASIN_INTERMARCHE,
    fini: texte(r.fini, 40) ?? new Date().toISOString(),
    arret: texte(r.arret),
    resultats,
  };
}

// ─── Journal visible dans Courses ────────────────────────────────────────────

export interface JournalDrive {
  le: string;
  ajoutes: number;
  aRelier: number;
  indisponibles: number;
  erreurs: number;
  arret?: string;
  details: { nom: string; statut: StatutArticle; quantite?: number; message?: string; id: string }[];
}

export function resumerRetour(retour: RetourDrive, noms: Map<string, string>): JournalDrive {
  const compter = (s: StatutArticle) => retour.resultats.filter((r) => r.statut === s).length;
  return {
    le: retour.fini,
    ajoutes: compter('ajoute'),
    aRelier: compter('a_relier'),
    indisponibles: compter('indisponible'),
    erreurs: compter('erreur'),
    arret: retour.arret,
    details: retour.resultats.map((r) => ({
      id: r.id,
      nom: noms.get(r.id) ?? 'Article',
      statut: r.statut,
      quantite: r.quantite,
      message: r.message,
    })),
  };
}
