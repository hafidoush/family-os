/**
 * FAMILY OS — Envoi au drive : lectures et écritures dans la base de l'appareil
 * src/core/drive/driveService.ts
 *
 * Ce qui est écrit (et synchronisé comme le reste) :
 *  - Produit.envoiDrive : « ne pas envoyer » retenu pour les basiques du placard ;
 *  - Produit.intermarche : l'article Intermarché choisi une fois ;
 *  - CoursesItem.auPanierDrive : mis au panier (l'article n'est PAS coché).
 * Le journal du dernier envoi reste sur l'appareil (localStorage).
 */

import { db } from '../db/database';
import { withUpdate } from '../db/helpers';
import { trouverOuCreerProduit } from '../produits/ProduitService';
import type { CoursesItem, Produit } from '@shared/types';
import {
  estBasiquePlacard,
  preparerLignes,
  resumerRetour,
  type JournalDrive,
  type LigneEnvoi,
  type RetourDrive,
} from './envoiDrive';

const CLE_JOURNAL = 'familyos-journal-drive';
const CLE_RETOURS = 'familyos-drive-retours-appliques';

export async function chargerLignesEnvoi(): Promise<LigneEnvoi[]> {
  const [items, produits] = await Promise.all([
    db.coursesItems.filter((i) => !i.coche && !i.archive && !i.deletedAt).toArray(),
    db.produits.filter((p) => !p.deletedAt).toArray(),
  ]);
  return preparerLignes(items, new Map(produits.map((p) => [p.id, p])));
}

/** Produit de la ligne ; pour un article saisi librement, il est créé dans le catalogue. */
async function produitDeLigne(item: CoursesItem): Promise<Pick<Produit, "id"> | undefined> {
  if (item.produit) {
    const p = await db.produits.get(item.produit);
    if (p && !p.deletedAt) return p;
  }
  if (!item.nom?.trim()) return undefined;
  const p = await trouverOuCreerProduit(item.nom, item.categorieProduitId ? { categorie: item.categorieProduitId } : {});
  await db.coursesItems.update(item.id, withUpdate<CoursesItem>({ produit: p.id }));
  return p;
}

/**
 * Retient les choix faits à l'écran : un basique coché sera proposé coché la
 * prochaine fois, un article décoché le sera aussi. Rien n'est écrit si le
 * choix correspond déjà au réglage par défaut.
 */
export async function retenirChoix(lignes: LigneEnvoi[]): Promise<void> {
  for (const l of lignes) {
    if (l.dejaAuPanier) continue; // décoché parce que déjà envoyé : pas un choix
    const item = await db.coursesItems.get(l.coursesItemId);
    if (!item) continue;
    const existant = item.produit ? await db.produits.get(item.produit) : undefined;
    const actuel = existant?.envoiDrive ?? !estBasiquePlacard(l.nom);
    if (actuel === l.coche) continue;
    const produit = existant ?? (await produitDeLigne(item));
    if (!produit) continue;
    await db.produits.update(produit.id, withUpdate<Produit>({ envoiDrive: l.coche }));
  }
}

function retoursAppliques(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_RETOURS) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Applique le compte rendu du relais : articles « au panier », produits reliés,
 * journal. Un même compte rendu n'est appliqué qu'une fois.
 */
export async function appliquerRetour(retour: RetourDrive): Promise<{ journal: JournalDrive; dejaApplique: boolean }> {
  const cle = `${retour.envoi}|${retour.fini}`;
  const noms = new Map<string, string>();
  for (const r of retour.resultats) {
    const item = await db.coursesItems.get(r.id);
    if (item) noms.set(r.id, item.nom || (item.produit ? (await db.produits.get(item.produit))?.nom : '') || 'Article');
  }
  const journal = resumerRetour(retour, noms);
  if (retoursAppliques().includes(cle)) return { journal, dejaApplique: true };

  for (const r of retour.resultats) {
    const item = await db.coursesItems.get(r.id);
    if (!item || item.deletedAt) continue;
    if (r.lien) {
      const produit = await produitDeLigne(item);
      if (produit) {
        await db.produits.update(
          produit.id,
          withUpdate<Produit>({
            intermarche: { ...r.lien, magasin: retour.magasin, relieLe: retour.fini },
            envoiDrive: true,
          }),
        );
      }
    }
    if (r.statut === 'ajoute' && r.quantite) {
      await db.coursesItems.update(
        r.id,
        withUpdate<CoursesItem>({ auPanierDrive: { le: retour.fini, quantite: r.quantite } }),
      );
    }
  }

  localStorage.setItem(CLE_JOURNAL, JSON.stringify(journal));
  localStorage.setItem(CLE_RETOURS, JSON.stringify([...retoursAppliques(), cle].slice(-20)));
  return { journal, dejaApplique: false };
}

export function lireJournal(): JournalDrive | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_JOURNAL) ?? 'null');
    return v && typeof v === 'object' && typeof v.le === 'string' ? (v as JournalDrive) : null;
  } catch {
    return null;
  }
}

export function effacerJournal(): void {
  localStorage.removeItem(CLE_JOURNAL);
}
