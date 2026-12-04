// ==UserScript==
// @name         Family OS → panier Intermarché
// @namespace    https://hafidoush.github.io/family-os/
// @version      1.0.3
// @description  Remplit ton panier Intermarché avec la liste envoyée par Family OS. Ne choisit jamais de créneau, ne commande pas, ne paie pas.
// @match        https://www.intermarche.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

/*
 * Ce relais ne fait rien tant que Family OS ne lui a pas envoyé de liste
 * (bouton « Envoyer au drive »). Il agit seulement quand tu touches
 * « Remplir mon panier », une requête à la fois, avec une pause d'environ
 * une seconde. Si Intermarché affiche une vérification (anti-robot), il
 * s'arrête et te le dit. Il ne connaît ni ne lit ton mot de passe.
 */

(function () {
  'use strict';

  const CLE_ENVOI = 'familyos-drive';
  const CLE_SESSION = 'familyos-drive-envoi';
  const CLE_CHOIX = 'familyos-drive-choix';
  const RETOURS_PERMIS = [/^https:\/\/hafidoush\.github\.io\/family-os\//, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//];
  const PAUSE_MS = 1000;
  const PAUSE_ALEA_MS = 600;
  const VERSION = '1.0.3';

  // ─── Outils sans effet (testés à part) ─────────────────────────────────────

  function encoderPaquet(valeur) {
    const octets = new TextEncoder().encode(JSON.stringify(valeur));
    let binaire = '';
    for (const o of octets) binaire += String.fromCharCode(o);
    return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decoderPaquet(texte) {
    const b64 = texte.replace(/-/g, '+').replace(/_/g, '/');
    const binaire = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(octets));
  }

  /** Vérifie la liste reçue de Family OS ; renvoie null si elle n'est pas conforme. */
  function lireEnvoi(brut) {
    if (!brut || typeof brut !== 'object' || brut.v !== 1 || !Array.isArray(brut.articles)) return null;
    if (typeof brut.retour !== 'string' || !RETOURS_PERMIS.some((r) => r.test(brut.retour))) return null;
    const magasin = typeof brut.magasin === 'string' && /^\d{3,6}$/.test(brut.magasin) ? brut.magasin : null;
    if (!magasin || typeof brut.cree !== 'string') return null;
    const articles = brut.articles
      .slice(0, 150)
      .filter((a) => a && typeof a.id === 'string' && typeof a.nom === 'string' && a.nom.trim())
      .map((a) => ({
        id: a.id.slice(0, 80),
        nom: a.nom.trim().slice(0, 120),
        articles: Number.isFinite(a.articles) ? Math.max(1, Math.min(99, Math.round(a.articles))) : 1,
        quantite: Number.isFinite(a.quantite) ? a.quantite : undefined,
        unite: typeof a.unite === 'string' ? a.unite.slice(0, 20) : undefined,
        itemId: typeof a.itemId === 'string' && /^[0-9A-Za-z_-]{1,40}$/.test(a.itemId) ? a.itemId : undefined,
        libelle: typeof a.libelle === 'string' ? a.libelle.slice(0, 200) : undefined,
      }));
    return { v: 1, cree: brut.cree.slice(0, 40), magasin, retour: brut.retour, articles };
  }

  function normaliser(nom) {
    return String(nom)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Conversion « quantité de la liste » → nombre d'articles
  // (mêmes règles que src/core/drive/quantites.ts dans Family OS)
  function normaliserUnite(u) {
    return String(u).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(s\)|s$/g, '').trim();
  }
  function lireUnite(unite) {
    if (!unite) return null;
    const u = normaliserUnite(unite);
    const table = {
      g: ['masse', 1], gr: ['masse', 1], gramme: ['masse', 1], kg: ['masse', 1000], kilo: ['masse', 1000],
      kilogramme: ['masse', 1000], mg: ['masse', 0.001], ml: ['volume', 1], cl: ['volume', 10], dl: ['volume', 100],
      l: ['volume', 1000], litre: ['volume', 1000],
    };
    if (table[u]) return table[u];
    const comptes = ['piece', 'pce', 'pc', 'u', 'unite', 'boite', 'sachet', 'bouteille', 'barquette', 'tranche', 'pot', 'paquet', 'brique', 'tube'];
    return comptes.includes(u) ? ['compte', 1] : null;
  }
  function estUnContenant(unite) {
    return !!unite && !['piece', 'pce', 'pc', 'u', 'unite'].includes(normaliserUnite(unite));
  }
  function piecesParLot(format) {
    const f = String(format || '').toLowerCase();
    const m =
      f.match(/(\d+)\s*x\s*\d/) ||
      f.match(/\bles\s+(\d+)\b/) ||
      f.match(/\bde\s+(\d+)\b(?!\s*(?:[,.]\d+\s*)?(?:g|gr|kg|mg|ml|cl|dl|l)\b)/);
    const n = m ? Number(m[1]) : NaN;
    return n > 1 ? n : null;
  }
  function convertirQuantite(quantite, unite, c) {
    if (!(quantite > 0)) return { articles: 1, doute: false };
    const format = c.format || '';
    const demande = lireUnite(unite);
    if (!demande || demande[0] === 'compte') {
      const parLot = estUnContenant(unite) ? null : piecesParLot(format);
      if (parLot) {
        const ratio = quantite / parLot;
        const articles = Math.max(1, Math.ceil(ratio - 1e-9));
        const exact = Number.isInteger(quantite) && (ratio <= 1 || Number.isInteger(ratio));
        return exact ? { articles, doute: false } : { articles, doute: true };
      }
      const articles = Math.max(1, Math.ceil(quantite - 1e-9));
      const lot = estUnContenant(unite)
        ? /\d\s*x\s*\d|\b(lot|pack|les\s+\d+)\b/i.test(format)
        : piecesParLot(format) !== null || /\b(lot|pack)\b/i.test(format);
      if (lot || !Number.isInteger(quantite)) return { articles, doute: true };
      return { articles, doute: false };
    }
    const vendu = c.uniteMesure === 'g' ? ['masse', 1] : c.uniteMesure === 'ml' ? ['volume', 1] : null;
    if (!vendu || vendu[0] !== demande[0] || !(c.contenance > 0)) return { articles: 1, doute: true };
    const ratio = (quantite * demande[1]) / c.contenance;
    const arrondi = Math.round(ratio);
    if (arrondi >= 1 && Math.abs(ratio - arrondi) <= 0.1 * arrondi) return { articles: arrondi, doute: false };
    if (ratio < 1) return { articles: 1, doute: false };
    return { articles: Math.ceil(ratio), doute: true };
  }

  /** Un produit de la recherche Intermarché → une proposition à afficher. */
  function produitVersChoix(p) {
    if (!p || p.itemId === undefined || p.itemId === null) return null;
    const code = p.typeProduit && p.typeProduit.uniteByCode;
    let contenance;
    let uniteMesure;
    if (code === 'L' && p.volume > 0) { contenance = p.volume; uniteMesure = 'ml'; }
    else if (p.poidsNet > 0) { contenance = p.poidsNet; uniteMesure = 'g'; }
    else if (p.volume > 0) { contenance = p.volume; uniteMesure = 'ml'; }
    return {
      itemId: String(p.itemId),
      libelle: String(p.libelle || '').trim(),
      marque: p.marque ? String(p.marque) : undefined,
      conditionnement: p.conditionnement ? String(p.conditionnement) : undefined,
      contenance,
      uniteMesure,
      image: Array.isArray(p.images) && /^https:\/\//.test(p.images[0] || '') ? p.images[0] : undefined,
      prix: typeof p.prix === 'number' ? p.prix : undefined,
      disponible: p.dispoCataloguePdv !== false && !(typeof p.stock === 'number' && p.stock <= 0),
      trackingCode: p.tracking && typeof p.tracking.code === 'string' ? p.tracking.code : undefined,
      qteMax: typeof p.qteMaxPanier === 'number' ? p.qteMaxPanier : 99,
    };
  }

  /** Les 3 premières propositions disponibles (ordre de pertinence d'Intermarché). */
  function troisPropositions(reponse) {
    const produits = (reponse && Array.isArray(reponse.produits) && reponse.produits) || [];
    return produits.map(produitVersChoix).filter((c) => c && c.libelle && c.disponible).slice(0, 3);
  }

  /** Le « dernier panier connu » que le site envoie avec chaque changement, tiré d'une réponse du panier. */
  function dernierPanierDepuisReponse(r) {
    const carts = (r && Array.isArray(r.carts) ? r.carts : [])
      .filter((c) => c && (c.amount !== 0 || c.itemsNumber !== 0))
      .map((c) => ({
        items: (Array.isArray(c.items) ? c.items : []).map((i) => {
          const o = {
            id: i.id,
            quantity: i.quantity,
            price: i.item && i.item.prix,
            amount: i.amount,
            acceptSubstitution: i.acceptSubstitution,
            item: i.item,
          };
          if (i.item && i.item.itemParentId) o.itemParentId = i.item.itemParentId;
          if (i.comment) o.comment = i.comment;
          return o;
        }),
        catalog: c.catalog,
        amount: c.amount,
        seller: { id: c.seller && c.seller.id, name: c.seller && c.seller.name },
        acceptSubstitution: c.acceptSubstitution,
      }));
    return { carts, synchronizeDateTime: (r && r.synchronizeDateTime) || horodatage() };
  }

  /** Même chose, à partir de l'état que le site garde sur l'appareil (persist:cart). */
  function dernierPanierDepuisSite(etat) {
    const sousPaniers = (etat && Array.isArray(etat.subCarts) ? etat.subCarts : []).filter((s) => s && (s.total !== 0 || s.qty !== 0));
    const carts = sousPaniers.map((s) => ({
      items: Object.values(s.items || {}).map((t) => {
        const p = t.product || {};
        const prix = p.prices && p.prices.productPrice ? p.prices.productPrice.value : undefined;
        const info = p.informations || {};
        return {
          id: p.id,
          itemParentId: p.itemParentId,
          quantity: t.qty,
          price: prix,
          amount: t.total,
          acceptSubstitution: t.acceptSubstitution,
          comment: t.comment,
          item: {
            itemId: p.id,
            itemParentId: p.itemParentId,
            idProduit: p.id,
            produitEan13: p.ean,
            pviIncrement: info.pvi,
            prix,
            prixBarre: p.prices && p.prices.crossedOutPrice ? p.prices.crossedOutPrice.value : undefined,
            privateData: p.privateData,
            poidsMinimum: info.poidsMinimum,
          },
        };
      }),
      catalog: s.type,
      amount: s.total,
      seller: { id: s.seller && s.seller.sellerId, name: s.seller && s.seller.sellerName },
      acceptSubstitution: s.acceptSubstitution,
    }));
    return { carts, synchronizeDateTime: (etat && etat.synchronizedAt) || horodatage() };
  }

  /** Quantité d'un article dans une réponse du panier, et s'il est signalé indisponible. */
  function etatArticle(r, itemId) {
    let quantite = 0;
    let probleme = null;
    for (const c of (r && Array.isArray(r.carts) ? r.carts : [])) {
      for (const i of c.items || []) if (String(i.id) === String(itemId)) quantite += i.quantity || 0;
      const inv = (c.metaData && c.metaData.invalid) || {};
      const dans = (liste) => Array.isArray(liste) && liste.some((x) => String(x.itemId) === String(itemId));
      if (dans(inv.unavailables) || dans(inv.stocks)) probleme = 'indisponible';
      else if (dans(inv.partialStocks)) probleme = 'stock insuffisant';
      else if (dans(inv.exceededQuantities)) probleme = 'quantité maximale dépassée';
    }
    return { quantite, probleme };
  }

  /** Réponse d'Intermarché qui ressemble à une vérification anti-robot (DataDome). */
  function estVerification(statut, typeContenu, texte) {
    if (statut !== 403 && statut !== 429) return false;
    const t = String(texte || '').slice(0, 4000).toLowerCase();
    return /captcha-delivery|datadome|geo\.captcha|ct\.captcha/.test(t) || !/json/.test(String(typeContenu || ''));
  }

  function horodatage(d) {
    const x = d || new Date();
    const p = (n) => String(Math.abs(n)).padStart(2, '0');
    const dec = -x.getTimezoneOffset();
    return (
      `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}:${p(x.getSeconds())}` +
      `${dec >= 0 ? '+' : '-'}${p(Math.trunc(dec / 60))}:${p(dec % 60)}`
    );
  }

  const outils = {
    encoderPaquet, decoderPaquet, lireEnvoi, convertirQuantite, piecesParLot, produitVersChoix, troisPropositions,
    dernierPanierDepuisReponse, dernierPanierDepuisSite, etatArticle, estVerification, horodatage, normaliser,
  };
  // Hors navigateur (tests) : on expose les outils, rien d'autre.
  if (typeof window === 'undefined' || globalThis.__FAMILYOS_RELAIS_TEST__ === true) {
    globalThis.FamilyOSRelais = outils;
    return;
  }

  // ─── Sur la page Intermarché ───────────────────────────────────────────────

  // 0. Petit journal de ce qui arrive au panneau, gardé sur cet appareil
  //    (sans rien de personnel). Lisible en ouvrant intermarche.com/#familyos-diag
  const CLE_TRACE = 'familyos-drive-trace';
  let derniereTrace = '';
  function trace(m) {
    if (m === derniereTrace) return;
    derniereTrace = m;
    try {
      const t = JSON.parse(localStorage.getItem(CLE_TRACE) || '[]');
      const d = new Date();
      t.push(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')} ${m}`);
      localStorage.setItem(CLE_TRACE, JSON.stringify(t.slice(-60)));
    } catch (e) { /* rien */ }
  }
  if (/[#&]familyos-diag\b/.test(location.hash)) {
    history.replaceState(history.state, '', location.pathname + location.search);
    const montrer = () => setTimeout(() => {
      let t = [];
      try { t = JSON.parse(localStorage.getItem(CLE_TRACE) || '[]'); } catch (e) { /* rien */ }
      alert(`Family OS v${VERSION} — journal du panneau\n\n${t.slice(-25).join('\n') || '(vide : le relais n\'a jamais démarré avec une liste)'}`);
    }, 500);
    if (document.readyState === 'complete') montrer(); else window.addEventListener('load', montrer, { once: true });
  }

  // 1. Une liste arrive de Family OS (après « # ») : on la garde pour cet onglet
  //    et on la retire aussitôt de l'adresse.
  try {
    const m = location.hash.match(new RegExp(`[#&]${CLE_ENVOI}=([A-Za-z0-9_-]+)`));
    if (m) {
      localStorage.removeItem(CLE_TRACE);
      derniereTrace = '';
      trace(`liste reçue sur ${location.pathname}`);
      const envoi = lireEnvoi(decoderPaquet(m[1]));
      history.replaceState(history.state, '', location.pathname + location.search);
      if (envoi) sessionStorage.setItem(CLE_SESSION, JSON.stringify({ envoi, etat: 'accueil', resultats: [] }));
    }
  } catch (e) {
    /* liste illisible : on ne fait rien */
  }

  function lireSession() {
    try {
      return JSON.parse(sessionStorage.getItem(CLE_SESSION) || 'null');
    } catch (e) {
      return null;
    }
  }
  function ecrireSession(s) {
    sessionStorage.setItem(CLE_SESSION, JSON.stringify(s));
  }

  // Pas de liste en attente dans cet onglet : le relais ne fait rien du tout.
  if (!lireSession()) return;

  trace(`v${VERSION} démarre sur ${location.pathname} (${document.readyState})`);
  window.addEventListener('pagehide', (e) => trace(`page quittée${e.persisted ? ' (mise de côté)' : ''}`));
  window.addEventListener('pageshow', (e) => { if (e.persisted) trace('page reprise'); });
  document.addEventListener('visibilitychange', () => trace(document.visibilityState === 'hidden' ? 'onglet caché' : 'onglet visible'));
  window.addEventListener('load', () => trace('page chargée'), { once: true });

  function lirePersiste(cle) {
    try {
      const brut = JSON.parse(localStorage.getItem(cle) || '{}');
      const r = {};
      for (const k of Object.keys(brut)) {
        try { r[k] = JSON.parse(brut[k]); } catch (e) { r[k] = brut[k]; }
      }
      return r;
    } catch (e) {
      return {};
    }
  }

  function clientConnecte() {
    const auth = lirePersiste('persist:auth');
    return auth.user && auth.user.id ? String(auth.user.id) : null;
  }

  function lireCookie(nom) {
    const m = document.cookie.match(new RegExp(`(?:^|; )${nom}=([^;]*)`));
    return m ? decodeURIComponent(m[1]) : null;
  }

  function hex(n) {
    const o = new Uint8Array(n);
    crypto.getRandomValues(o);
    return Array.from(o, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function entetes(service, extra) {
    const h = {
      'content-type': 'application/json',
      'x-red-device': 'red_fo_desktop',
      'x-red-version': '3',
      'x-service-name': service,
      'x-itm-user-agent': navigator.userAgent,
      'x-is-server': 'false',
      'x-call-trace': 'web',
      'X-B3-Sampled': '1',
      'X-B3-SpanId': hex(8),
      'x-b3-traceid': hex(16),
    };
    const appareil = lireCookie('itm_device_id');
    if (appareil) {
      h['x-itm-device-fp'] = appareil;
      h['x-itm-session-id'] = appareil;
    }
    return Object.assign(h, extra || {});
  }

  class Verification extends Error {}
  class Deconnecte extends Error {}

  async function appeler(url, options) {
    const r = await fetch(url, Object.assign({ credentials: 'include' }, options));
    const type = r.headers.get('content-type') || '';
    const texte = await r.text();
    if (estVerification(r.status, type, texte)) throw new Verification('Intermarché demande une vérification.');
    if (r.status === 401) throw new Deconnecte('Tu n\'es plus connectée à Intermarché.');
    if (!r.ok) throw new Error(`Intermarché a répondu ${r.status}.`);
    try {
      return JSON.parse(texte);
    } catch (e) {
      throw new Error('Réponse illisible d\'Intermarché.');
    }
  }

  function pause() {
    return new Promise((ok) => setTimeout(ok, PAUSE_MS + Math.random() * PAUSE_ALEA_MS));
  }

  function rechercher(magasin, mot) {
    return appeler(`/api/service/produits/v4/pdvs/${magasin}/products/byKeywordAndCategory`, {
      method: 'POST',
      headers: entetes('produits', { 'x-optional-oauth': 'true' }),
      body: JSON.stringify({ keyword: mot, page: 1, size: 12, filtres: [], tri: 'pertinence' }),
    });
  }

  function changerPanier(magasin, client, evenements, dernier) {
    return appeler(`/api/service/cart/v2/carts/${encodeURIComponent(client)}?storeId=${magasin}`, {
      method: 'PATCH',
      headers: entetes('cart', { 'x-oauth': 'true', 'X-Glm-App-Version': '3', 'X-Glm-App-Name': 'red_fo_desktop' }),
      body: JSON.stringify({ customerDateTime: horodatage(), events: evenements, lastSynchronizedCart: dernier }),
    });
  }

  function choixRetenus() {
    try { return JSON.parse(localStorage.getItem(CLE_CHOIX) || '{}') || {}; } catch (e) { return {}; }
  }
  function retenirChoix(nom, choix) {
    const tous = choixRetenus();
    tous[normaliser(nom)] = choix;
    localStorage.setItem(CLE_CHOIX, JSON.stringify(tous));
  }

  // ─── Panneau ───────────────────────────────────────────────────────────────

  const STYLE = `
    :host { all: initial; }
    .p { position: fixed; top: 12px; right: 12px; left: 12px; margin-left: auto; max-width: 440px; max-height: calc(100vh - 24px);
      overflow: auto; z-index: 2147483647; background: #fff; color: #1A1825; border-radius: 18px;
      box-shadow: 0 12px 40px rgba(26,24,37,.25); border: 1px solid rgba(167,139,250,.45);
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif; }
    .t { display:flex; align-items:center; gap:8px; padding:14px 16px; background: hsl(255,70%,96%); border-bottom:1px solid rgba(167,139,250,.3); }
    .t b { flex:1; font-size:15px; }
    .x { border:none; background:transparent; font-size:20px; color:#6B6880; cursor:pointer; }
    .c { padding: 14px 16px; }
    .c p { margin: 0 0 10px; }
    .s { color:#6B6880; font-size:13px; }
    .avert { color:#92600A; }
    .btn { display:block; width:100%; min-height:44px; margin-top:8px; border:none; border-radius:12px; font-weight:700; font-size:15px; cursor:pointer; }
    .btn1 { background:#6F7ED6; color:#fff; }
    .btn2 { background:#F1EEF8; color:#1A1825; }
    .btn:disabled { opacity:.5; cursor:default; }
    ul { list-style:none; margin:0; padding:0; }
    li.l { padding:6px 0; border-bottom:1px solid #F1EEF8; display:flex; gap:8px; justify-content:space-between; }
    .bloc { padding:10px 0 14px; border-bottom:1px solid #EDE9F6; }
    .bloc h4 { margin:0 0 6px; font-size:15px; }
    .prop { display:flex; gap:10px; align-items:center; width:100%; text-align:left; padding:8px; margin:6px 0; border-radius:12px;
      border:1.5px solid #E6E1F3; background:#fff; cursor:pointer; font:inherit; color:inherit; }
    .prop.on { border-color:#6F7ED6; background:hsl(232,60%,97%); }
    .prop img { width:44px; height:44px; object-fit:contain; border-radius:8px; background:#fafafa; flex:none; }
    .prop span { display:block; }
    .nb { display:flex; align-items:center; gap:8px; margin-top:6px; }
    .nb button { width:30px; height:30px; border-radius:50%; border:none; background:#F1EEF8; font-size:16px; cursor:pointer; }
    .ok { color: hsl(142,50%,30%); } .ko { color:#B4232C; }
  `;

  let racine = null;
  let hote = null;

  // Le site Intermarché reconstruit toute la page juste après son ouverture
  // (et parfois en naviguant) : notre panneau est alors retiré. On le remet.
  function decrire(n) {
    if (!n || !n.tagName) return '?';
    const cls = typeof n.className === 'string' && n.className.trim() ? `.${n.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${cls}`.slice(0, 60);
  }
  const STYLE_HOTE = [['position', 'fixed'], ['top', '0'], ['left', '0'], ['right', '0'], ['bottom', 'auto'],
    ['z-index', '2147483647'], ['display', 'block'], ['visibility', 'visible'], ['opacity', '1'], ['transform', 'none']];
  function imposerStyle() {
    for (const [k, v] of STYLE_HOTE) if (hote.style.getPropertyValue(k) !== v || hote.style.getPropertyPriority(k) !== 'important') hote.style.setProperty(k, v, 'important');
  }
  let chemin = location.pathname;
  function garderPanneau() {
    if (location.pathname !== chemin) { chemin = location.pathname; trace(`le site change de page : ${chemin}`); }
    if (!hote) return;
    const parent = document.body || document.documentElement;
    // Retiré par le site, ou recouvert par une fenêtre ajoutée après lui : on le remet au-dessus
    if (!hote.isConnected) trace('panneau retiré par le site, remis');
    else if (hote.parentNode !== parent) trace('panneau déplacé par le site, remis');
    else if (hote.nextElementSibling) trace(`élément ajouté après le panneau : ${decrire(hote.nextElementSibling)}`);
    if (!hote.isConnected || hote.parentNode !== parent || hote.nextElementSibling) parent.appendChild(hote);
    imposerStyle();
  }
  // Vérifie aussi que le panneau se voit vraiment (rien ne le cache ni ne le recouvre)
  function verifierVisible() {
    if (!hote || !racine || !hote.isConnected) return;
    const cs = getComputedStyle(hote);
    if (cs.display === 'none' || cs.visibility !== 'visible' || Number(cs.opacity) < 0.5) return trace(`panneau caché (display ${cs.display}, visibility ${cs.visibility}, opacity ${cs.opacity})`);
    const r = racine.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return trace(`panneau de taille nulle (${Math.round(r.width)}×${Math.round(r.height)})`);
    if (r.bottom < 0 || r.top > innerHeight) return trace(`panneau hors de l'écran (haut ${Math.round(r.top)})`);
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + Math.min(20, r.height / 2)));
    const dessus = document.elementFromPoint(x, y);
    if (dessus && dessus !== hote) return trace(`panneau recouvert par ${decrire(dessus)}`);
    trace('panneau visible');
  }
  setInterval(() => { garderPanneau(); verifierVisible(); }, 500);
  new MutationObserver(garderPanneau).observe(document, { childList: true, subtree: true });

  function panneau() {
    if (racine) return racine;
    hote = document.createElement('div');
    hote.id = 'familyos-drive';
    imposerStyle();
    (document.body || document.documentElement).appendChild(hote);
    trace('panneau affiché');
    const ombre = hote.attachShadow({ mode: 'open' });
    ombre.innerHTML = `<style>${STYLE}</style><div class="p" role="dialog" aria-label="Family OS"></div>`;
    racine = ombre.querySelector('.p');
    return racine;
  }

  function el(tag, attrs, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'onclick') n.addEventListener('click', v);
      else if (k === 'class') n.className = v;
      else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
    }
    for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e.nodeType ? e : String(e));
    return n;
  }

  function afficher(titre, ...contenu) {
    const p = panneau();
    p.replaceChildren(
      el('div', { class: 't' }, el('b', {}, titre), el('span', { class: 's' }, `v${VERSION}`), el('button', { class: 'x', 'aria-label': 'Fermer', onclick: fermer }, '×')),
      el('div', { class: 'c' }, ...contenu),
    );
  }

  function fermer() {
    const s = lireSession();
    if (s && s.etat === 'ajout') return; // ne pas interrompre au milieu
    if (s && s.resultats && s.resultats.length && !confirm('Fermer sans revenir à Family OS ? Le compte rendu ne sera pas enregistré.')) return;
    sessionStorage.removeItem(CLE_SESSION);
    trace('panneau fermé avec ×');
    if (hote) hote.remove();
    hote = null;
    racine = null;
  }

  function prix(v) {
    return typeof v === 'number' ? v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) : '';
  }

  // ─── Étapes ────────────────────────────────────────────────────────────────

  function ecranAccueil(s) {
    const n = s.envoi.articles.length;
    const relies = s.envoi.articles.filter((a) => a.itemId).length;
    const client = clientConnecte();
    afficher(
      'Family OS → panier',
      el('p', {}, `${n} produit${n > 1 ? 's' : ''} à mettre dans ton panier Intermarché.`),
      el('p', { class: 's' },
        relies === n ? 'Tous sont déjà reliés à un article Intermarché.'
          : `${n - relies} à choisir une seule fois parmi 3 propositions, ${relies} déjà relié${relies > 1 ? 's' : ''}.`),
      client
        ? el('p', { class: 's' }, 'Rien n\'est commandé ni payé : à la fin, tu vérifies le panier, choisis le créneau et paies toi-même.')
        : el('p', { class: 'avert' }, 'Connecte-toi d\'abord à ton compte Intermarché (en haut de la page), puis touche « Reprendre ».'),
      client
        ? el('button', { class: 'btn btn1', onclick: () => demarrer() }, 'Remplir mon panier')
        : el('button', { class: 'btn btn1', onclick: () => ecranAccueil(lireSession()) }, 'Reprendre'),
      el('button', { class: 'btn btn2', onclick: fermer }, 'Annuler'),
    );
  }

  async function demarrer() {
    const s = lireSession();
    s.etat = 'recherche';
    s.propositions = s.propositions || {};
    ecrireSession(s);
    const aChercher = s.envoi.articles.filter((a) => !a.itemId && !s.propositions[a.id]);
    let i = 0;
    try {
      for (const a of aChercher) {
        i += 1;
        afficher('Recherche des produits', el('p', {}, `Recherche de « ${a.nom} » (${i}/${aChercher.length})…`),
          el('p', { class: 's' }, 'Une recherche à la fois, avec une petite pause.'));
        if (i > 1) await pause();
        const rep = await rechercher(s.envoi.magasin, a.nom);
        s.propositions[a.id] = troisPropositions(rep);
        ecrireSession(s);
      }
    } catch (e) {
      return arreter(s, e);
    }
    ecranChoix(s);
  }

  function ecranChoix(s) {
    s.etat = 'choix';
    s.choix = s.choix || {};
    const retenus = choixRetenus();
    const aChoisir = s.envoi.articles.filter((a) => !a.itemId);
    if (aChoisir.length === 0) return lancerAjout(s);
    for (const a of aChoisir) {
      if (s.choix[a.id] !== undefined) continue;
      const props = s.propositions[a.id] || [];
      const r = retenus[normaliser(a.nom)];
      const pre = (r && props.find((p) => p.itemId === r.itemId)) || null;
      s.choix[a.id] = pre ? { itemId: pre.itemId, nombre: nombrePour(a, pre).articles } : null;
    }
    ecrireSession(s);

    const blocs = aChoisir.map((a) => {
      const props = s.propositions[a.id] || [];
      const bloc = el('div', { class: 'bloc' });
      const dessiner = () => {
        const c = s.choix[a.id];
        const detail = [a.quantite, a.unite].filter((x) => x !== undefined && x !== '').join(' ');
        const enfants = [
          el('h4', {}, a.nom, detail ? el('span', { class: 's' }, ` · ${detail}`) : null),
          props.length === 0 ? el('p', { class: 'avert' }, 'Aucun article disponible trouvé : il restera « à relier ».') : null,
          ...props.map((p) =>
            el('button', {
              class: `prop ${c && c !== 'aucun' && c.itemId === p.itemId ? 'on' : ''}`,
              onclick: () => { s.choix[a.id] = { itemId: p.itemId, nombre: nombrePour(a, p).articles }; ecrireSession(s); dessiner(); },
            },
            p.image ? el('img', { src: p.image, alt: '' }) : null,
            el('span', {}, el('span', {}, el('b', {}, p.libelle)),
              el('span', { class: 's' }, [p.marque, p.conditionnement, prix(p.prix)].filter(Boolean).join(' · '))))),
          props.length > 0
            ? el('button', {
                class: `prop ${c === 'aucun' ? 'on' : ''}`,
                onclick: () => { s.choix[a.id] = 'aucun'; ecrireSession(s); dessiner(); },
              }, el('span', {}, 'Aucun ne convient (à relier plus tard)'))
            : null,
          c && c !== 'aucun' ? el('div', { class: 'nb' },
            el('button', { 'aria-label': 'Un de moins', onclick: () => { c.nombre = Math.max(1, c.nombre - 1); ecrireSession(s); dessiner(); } }, '−'),
            el('b', {}, `${c.nombre} article${c.nombre > 1 ? 's' : ''}`),
            el('button', { 'aria-label': 'Un de plus', onclick: () => { c.nombre = Math.min(99, c.nombre + 1); ecrireSession(s); dessiner(); } }, '+'),
            doutePour(a, props.find((p) => p.itemId === c.itemId)) ? el('span', { class: 'avert' }, 'à vérifier') : null)
            : null,
        ];
        bloc.replaceChildren(...enfants.filter(Boolean));
      };
      dessiner();
      return bloc;
    });

    afficher('Choisir une fois',
      el('p', { class: 's' }, 'Touche l\'article qui convient. Ton choix sera retenu pour les prochaines fois.'),
      ...blocs,
      el('button', { class: 'btn btn1', onclick: () => lancerAjout(lireSession()) }, 'Valider et remplir le panier'),
      el('button', { class: 'btn btn2', onclick: fermer }, 'Annuler'));
  }

  function nombrePour(a, p) {
    if (a.quantite === undefined) return { articles: a.articles || 1, doute: false };
    return convertirQuantite(a.quantite, a.unite, { format: p.conditionnement, contenance: p.contenance, uniteMesure: p.uniteMesure });
  }
  function doutePour(a, p) {
    return !!(p && a.quantite !== undefined && nombrePour(a, p).doute);
  }

  async function lancerAjout(s) {
    // Ce qu'il faut ajouter : articles déjà reliés + choix faits à l'écran
    const taches = [];
    s.resultats = s.resultats || [];
    const faits = new Set(s.resultats.map((r) => r.id));
    for (const a of s.envoi.articles) {
      if (faits.has(a.id)) continue;
      if (a.itemId) {
        taches.push({ a, itemId: a.itemId, nombre: a.articles, libelle: a.libelle || a.nom });
        continue;
      }
      const c = s.choix && s.choix[a.id];
      const p = c && c !== 'aucun' && (s.propositions[a.id] || []).find((x) => x.itemId === c.itemId);
      if (!p) {
        s.resultats.push({ id: a.id, statut: 'a_relier', message: (s.propositions[a.id] || []).length ? 'aucun choix' : 'introuvable' });
        continue;
      }
      retenirChoix(a.nom, { itemId: p.itemId });
      const { trackingCode, disponible, qteMax, ...lien } = p;
      taches.push({ a, itemId: p.itemId, nombre: Math.min(c.nombre, qteMax || 99), libelle: p.libelle, trackingCode, lien });
    }
    s.etat = 'ajout';
    ecrireSession(s);

    const client = clientConnecte();
    if (!client) return arreter(s, new Deconnecte('Tu n\'es plus connectée à Intermarché.'));
    const journal = el('ul', {});
    const progression = el('p', {}, '');
    afficher('Ajout au panier', progression, el('p', { class: 's' }, 'Un article à la fois. Ne ferme pas cette page.'), journal);

    let dernier = dernierPanierDepuisSite(lirePersiste('persist:cart'));
    try {
      // Synchronisation de départ, comme le fait le site à l'ouverture d'une page
      dernier = dernierPanierDepuisReponse(await changerPanier(s.envoi.magasin, client, [], dernier));
      let n = 0;
      for (const t of taches) {
        n += 1;
        progression.textContent = `${n}/${taches.length} — ${t.a.nom}`;
        await pause();
        const avant = etatArticle({ carts: dernier.carts.map((c) => ({ items: c.items })) }, t.itemId).quantite;
        const evenement = {
          catalog: 'PDV', itemId: t.itemId, quantity: t.nombre, dateTime: horodatage(), type: 'QUANTITY', acceptSubstitution: true,
        };
        if (t.trackingCode) evenement.trackingCode = t.trackingCode;
        const rep = await changerPanier(s.envoi.magasin, client, [evenement], dernier);
        dernier = dernierPanierDepuisReponse(rep);
        const apres = etatArticle(rep, t.itemId);
        const ajoute = Math.max(0, apres.quantite - avant);
        let resultat;
        if (ajoute > 0) resultat = { id: t.a.id, statut: 'ajoute', quantite: ajoute, message: apres.probleme || undefined };
        else if (apres.probleme) resultat = { id: t.a.id, statut: 'indisponible', message: apres.probleme };
        else resultat = { id: t.a.id, statut: 'erreur', message: 'pas ajouté par Intermarché' };
        if (t.lien) resultat.lien = t.lien;
        s.resultats.push(resultat);
        ecrireSession(s);
        journal.append(el('li', { class: 'l' }, el('span', {}, t.libelle),
          el('span', { class: resultat.statut === 'ajoute' ? 'ok' : 'ko' },
            resultat.statut === 'ajoute' ? `× ${ajoute}` : resultat.statut === 'indisponible' ? 'indisponible' : 'erreur')));
      }
    } catch (e) {
      return arreter(s, e);
    }
    ecranFin(s);
  }

  function urlRetour(s) {
    const retour = {
      v: 1, envoi: s.envoi.cree, magasin: s.envoi.magasin, fini: new Date().toISOString(),
      arret: s.arret || undefined, resultats: s.resultats || [],
    };
    return `${s.envoi.retour}?drive=${encoderPaquet(retour)}`;
  }

  function ecranFin(s) {
    s.etat = 'fini';
    ecrireSession(s);
    const r = s.resultats || [];
    const compte = (st) => r.filter((x) => x.statut === st).length;
    const ajoutes = compte('ajoute');
    afficher('C\'est fait',
      el('p', {}, el('b', {}, `${ajoutes} ajouté${ajoutes > 1 ? 's' : ''} au panier`)),
      compte('a_relier') ? el('p', {}, `${compte('a_relier')} à relier`) : null,
      compte('indisponible') ? el('p', {}, `${compte('indisponible')} indisponible${compte('indisponible') > 1 ? 's' : ''}`) : null,
      compte('erreur') ? el('p', { class: 'ko' }, `${compte('erreur')} erreur${compte('erreur') > 1 ? 's' : ''}`) : null,
      s.arret ? el('p', { class: 'avert' }, `Arrêté avant la fin : ${s.arret}`) : null,
      el('p', { class: 's' }, 'Vérifie le panier, choisis ton créneau et paie sur le site : Family OS ne le fait jamais.'),
      el('button', { class: 'btn btn1', onclick: () => { const u = urlRetour(s); sessionStorage.removeItem(CLE_SESSION); location.href = u; } }, 'Revenir à Family OS'),
      el('button', { class: 'btn btn2', onclick: () => { location.href = '/commandes/panier'; } }, 'Voir mon panier'));
  }

  function arreter(s, e) {
    s.arret = e instanceof Verification
      ? 'Intermarché a demandé une vérification (anti-robot). Le relais s\'est arrêté sans rien tenter.'
      : e instanceof Deconnecte
        ? 'tu n\'étais plus connectée à Intermarché.'
        : `erreur : ${e && e.message ? e.message : e}`;
    s.etat = 'arret';
    ecrireSession(s);
    afficher('Arrêt',
      el('p', { class: 'avert' }, e instanceof Verification
        ? 'Intermarché demande une vérification. Je m\'arrête là, sans essayer de la passer.'
        : e instanceof Deconnecte
          ? 'Tu n\'es plus connectée à Intermarché. Connecte-toi, puis touche « Reprendre ».'
          : `Un problème est survenu : ${e && e.message ? e.message : e}`),
      (s.resultats || []).length ? el('p', { class: 's' }, `${s.resultats.filter((x) => x.statut === 'ajoute').length} article(s) déjà ajouté(s) avant l'arrêt.`) : null,
      el('p', { class: 's' }, e instanceof Verification
        ? 'Si une vérification s\'affiche sur la page, tu peux la faire toi-même, puis toucher « Reprendre ».'
        : ''),
      el('button', { class: 'btn btn1', onclick: () => reprendre() }, 'Reprendre'),
      el('button', { class: 'btn btn2', onclick: () => { const u = urlRetour(s); sessionStorage.removeItem(CLE_SESSION); location.href = u; } }, 'Revenir à Family OS'));
  }

  function reprendre() {
    const s = lireSession();
    s.arret = undefined;
    ecrireSession(s);
    const resteARechercher = s.envoi.articles.some((a) => !a.itemId && !(s.propositions || {})[a.id]);
    if (!clientConnecte()) return ecranAccueil(s);
    if (resteARechercher) return demarrer();
    if (s.choix) return lancerAjout(s);
    return ecranChoix(s);
  }

  function lancer() {
    const s = lireSession();
    trace(`affichage de l'écran « ${s && s.etat} »`);
    if (!s || !s.envoi) return;
    if (s.etat === 'fini') return ecranFin(s);
    if (s.etat === 'arret' || s.etat === 'ajout' || s.etat === 'recherche') {
      // Page rechargée au milieu : on ne relance rien tout seul, on attend un geste.
      if (s.etat !== 'arret') s.arret = 'la page a été rechargée pendant le remplissage.';
      ecrireSession(s);
      return arreter(s, new Error(s.arret));
    }
    if (s.etat === 'choix') return ecranChoix(s);
    return ecranAccueil(s);
  }

  // On attend que le site ait fini de construire sa page avant d'afficher le panneau.
  function lancerApresChargement() { setTimeout(lancer, 800); }
  if (document.readyState === 'complete') lancerApresChargement();
  else window.addEventListener('load', lancerApresChargement, { once: true });
})();
