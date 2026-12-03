/**
 * FAMILY OS — Bibliothèque de photos intégrée
 *
 * Fichiers statiques de l'app (public/photos/bib/), jamais dans Supabase.
 * Un événement n'enregistre qu'une référence stable dans `photoId` :
 * « bib:marche-de-noel_01 ». Un numéro n'est jamais réutilisé pour une autre image.
 *
 * Bibliothèque v2 (03/12/2026, choisie photo par photo par l'utilisatrice) :
 * UNE photo par situation précise (71 situations), au lieu de 3 photos pour
 * 16 thèmes. Un thème n'appartient à aucune catégorie : « Marché de Noël » sert
 * aussi bien pour l'école que pour une sortie ou un voyage. Administratif,
 * Rendez-vous, Travail et Santé n'ont pas de photo : leur icône suffit.
 *
 * Les 48 photos de la v1 restent sur le disque et lisibles : un événement qui
 * les a enregistrées (« bib:musee_03 ») les affiche toujours.
 *
 * Les photos personnelles ne passent pas par ici (photosEvenements.ts).
 * Une ancienne version de l'app qui lit une référence qu'elle ne connaît pas
 * affiche la couleur et l'icône de la catégorie, sans erreur.
 */
import type { TaillePhoto } from './photosEvenements'

type Groupe = 'famille' | 'enfants' | 'couple' | 'moi' | 'sorties' | 'maison' | 'mariage' | 'anniv' | 'voyage' | 'ramadan' | 'ecole'

/** Les 71 situations : clé, libellé, groupe (pour ranger le choix de couverture), photo, mots qui la déclenchent. */
const SITUATIONS: [string, string, Groupe, string, RegExp][] = [
  // Les plus précises d'abord : la première qui correspond au titre gagne
  ['marche-de-noel', 'Marché de Noël', 'sorties', 'marche-de-noel_01', /\bmarches? de noel\b|\bvin chaud\b|\bchalets? de noel\b/],
  ['aid-el-fitr', 'Aïd el-Fitr', 'ramadan', 'aid-el-fitr_01', /\baid el[- ]?fitr\b|\baid (el[- ]?)?(seghir|sghir|essaghir)\b|\bfin du ramadan\b/],
  ['aid-el-adha', 'Aïd el-Adha', 'ramadan', 'aid-el-adha_01', /\baid el[- ]?adha\b|\baid (el[- ]?)?(kebir|kbir)\b|\bmouton\b/],
  ['iftar', 'Iftar', 'ramadan', 'iftar_01', /\biftar\b|\bftour\b|\brupture du jeune\b/],
  ['suhoor', 'Suhoor', 'ramadan', 'suhoor_01', /\b(suhoor|souhour|shour|s'hour|sahur)\b/],
  ['omra', 'Omra', 'ramadan', 'omra_01', /\b(omra|umrah|umra|hajj|la mecque|medine)\b/],
  ['apprentissage-religieux', 'Apprentissage religieux', 'ramadan', 'apprentissage-religieux_01', /\bcoran\w*|\b(ecole|cours) (coranique|d'arabe|arabe)\b|\bmadrasa\b|\btajwid\b/],
  ['mosquee', 'Mosquée', 'ramadan', 'mosquee_01', /\bmosquee\b|\btarawih\b|\bjumu'?a\b|\bpriere du vendredi\b/],
  ['ramadan', 'Ramadan', 'ramadan', 'ramadan_04', /\bramadan\b|\baid\b/],
  ['fete-ecole', 'Fête de l’école', 'ecole', 'fete-ecole_01', /\bkermesse\b|\bfete (de l'ecole|de fin d'annee|de la creche)\b/],
  ['spectacle-scolaire', 'Spectacle scolaire', 'ecole', 'spectacle-scolaire_01', /\bspectacle (de l'ecole|de fin d'annee|scolaire|de la classe|de noel)\b|\bchorale\b/],
  ['sortie-scolaire', 'Sortie scolaire', 'ecole', 'sortie-scolaire_01', /\bsortie scolaire\b|\bsortie (de|avec) (l'ecole|la classe)\b|\bclasse verte\b/],
  ['reunion-parents', 'Réunion parents-professeur', 'ecole', 'reunion-parents_01', /\breunion (des )?parents\b|\bparents?[- ]profs?\b|\bmaitresse\b|\bmaitre\b|\bconseil de classe\b|\bremise des bulletins\b/],
  ['rentree', 'Rentrée scolaire', 'ecole', 'rentree_01', /\brentree\b|\bfournitures\b|\bcartable\b/],
  ['fete-enfants', 'Fête d’enfants', 'anniv', 'fete-enfants_01', /\bgouter d'anniv\w*|\banniv\w* (de|d'|chez) (copain|copine|camarade)|\bfete d'enfants?\b|\banniv\w* (enfant|des enfants|des jumeaux)\b/],
  ['anniversaire-adulte', 'Anniversaire adulte', 'anniv', 'anniversaire-adulte_01', /\banniv\w* (de |d')?(maman|papa|mamie|papi|mon mari|ma femme|ma soeur|mon frere|tata|tonton)\b|\b(30|40|50|60|70|80) ans\b|\banniv\w* surprise\b|\bsoiree d'anniv\w*/],
  ['gateau-anniversaire', 'Gâteau d’anniversaire', 'anniv', 'gateau-anniversaire_01', /\banniv\w*|\bbougies\b|\bsouffler (les|ses) bougies\b/],
  ['fiancailles', 'Fiançailles', 'mariage', 'fiancailles_01', /\bfiancailles?\b|\bdemande en mariage\b/],
  ['henne', 'Henné', 'mariage', 'henne_01', /\bhenne\b|\bhenna\b/],
  ['mariage', 'Mariage', 'mariage', 'mariage_04', /\bmariage\b|\bnoces\b/],
  ['reception', 'Réception', 'mariage', 'reception_01', /\breception\b|\bcocktail\b|\bvin d'honneur\b|\bbapteme\b|\baqiqa\b/],
  ['fete-familiale', 'Fête familiale', 'mariage', 'fete-familiale_01', /\bfete\b.*\b(famille|mamie|papi|cousins?|cousines?|tata|tonton)\b|\b(famille|mamie|papi|cousins?|cousines?)\b.*\bfete\b|\bcrémaillere\b|\bcremaillere\b/],
  ['noel', 'Noël', 'maison', 'noel_01', /\bnoel\b|\bsapin\b|\breveillon\b|\bnouvel an\b/],
  ['raclette', 'Raclette', 'famille', 'raclette_01', /\braclette\b|\bfondue\b|\btartiflette\b/],
  ['barbecue', 'Barbecue', 'famille', 'barbecue_01', /\bbarbecue\b|\bbbq\b|\bbarbeuc\b|\bgrillades?\b|\bplancha\b/],
  ['brunch', 'Brunch', 'famille', 'brunch_01', /\bbrunch\b/],
  ['pique-nique', 'Pique-nique', 'famille', 'pique-nique_01', /\bpique-?nique\b/],
  ['visite-familiale', 'Visite familiale', 'famille', 'visite-familiale_01', /\b(visite|chez|voir|passer chez) (mamie|papi|mami|grand-?mere|grand-?pere|tata|tonton|la famille|les grands-parents)\b|\bgrands?-parents\b/],
  ['diner-amoureux', 'Dîner en amoureux', 'couple', 'diner-amoureux_01', /\bdiner (a deux|en amoureux|romantique)\b|\bresto (a deux|en amoureux)\b|\ben amoureux\b|\bsaint[- ]valentin\b|\banniversaire de (mariage|rencontre)\b/],
  ['cafe-a-deux', 'Café à deux', 'couple', 'cafe-a-deux_01', /\bcafe a deux\b|\bcafe en amoureux\b/],
  ['cinema-maison', 'Soirée cinéma à la maison', 'couple', 'cinema-maison_01', /\bsoiree (film|films|cine|cinema)\b|\bfilm a la maison\b|\bcinema a la maison\b|\bnetflix\b/],
  ['promenade', 'Promenade', 'couple', 'promenade_01', /\bpromenade\b|\bbalade\b|\bmarche a deux\b/],
  ['pate-a-modeler', 'Pâte à modeler', 'enfants', 'pate-a-modeler_01', /\bpate a (modeler|sel)\b|\bplay-?doh\b|\bargile\b/],
  ['peinture', 'Peinture', 'enfants', 'peinture_01', /\bpeinture\b|\bpeindre\b|\baquarelle\b|\bdessin\b|\batelier\b|\bbricolage\b|\bactivite manuelle\b/],
  ['patisserie', 'Pâtisserie', 'enfants', 'patisserie_01', /\bpatisserie\b|\bcookies?\b|\bcrepes?\b|\bgaufres?\b|\bfaire (un|des) gateaux?\b|\bcuisiner avec\b/],
  ['soiree-jeux', 'Soirée jeux', 'maison', 'soiree-jeux_01', /\bsoiree jeux\b|\bjeux entre (amis|copines|copains)\b|\bsoiree (cartes|uno)\b/],
  ['jeux-de-societe', 'Jeux de société', 'enfants', 'jeux-de-societe_01', /\bjeux? de societe\b|\bpuzzle\b|\bmemory\b|\bjeu de cartes\b/],
  ['aire-de-jeux', 'Aire de jeux', 'enfants', 'aire-de-jeux_01', /\baire de jeux\b|\bparc a jeux\b|\bjeux d'enfants\b|\btoboggan\b|\bbalancoire\b|\btrampoline\b/],
  ['dinosaures', 'Dinosaures', 'enfants', 'dinosaures_01', /\bdino\w*/],
  ['espace', 'Découverte de l’espace', 'enfants', 'espace_01', /\bespace\b|\bplanetarium\b|\betoiles\b|\bplanetes?\b|\bastronom\w*|\bfusee\b|\bcite de l'espace\b/],
  ['lecture', 'Lecture', 'moi', 'lecture_01', /\blecture\b|\blire\b|\blivres?\b|\bclub de lecture\b/],
  ['soins', 'Soins', 'moi', 'soins_01', /\bsoins?\b|\bspa\b|\bmassage\b|\bmanucure\b|\bongles?\b|\bonglerie\b|\besthetic\w*|\bhammam\b|\bepilation\b|\bsourcils\b/],
  ['coiffure', 'Coiffure', 'moi', 'coiffure_01', /\bcoiff\w*|\bcheveux\b|\bbrushing\b|\bcouleur cheveux\b/],
  ['shopping', 'Shopping', 'moi', 'shopping_01', /\bshopping\b|\bsoldes\b|\bboutiques?\b|\bmagasins?\b|\bcentre commercial\b/],
  ['cafe', 'Café', 'moi', 'cafe_01', /\bcafe\b|\bcoffee\b|\bsalon de the\b|\bthe avec\b/],
  ['detente', 'Moment de détente', 'moi', 'detente_01', /\bdetente\b|\brepos\b|\bbain\b|\bsieste\b|\bme reposer\b|\bmoment pour moi\b|\btemps pour moi\b|\byoga\b|\bmeditation\b/],
  ['bibliotheque', 'Bibliothèque', 'sorties', 'bibliotheque_04', /\bbiblio\w*|\bmediatheque\b|\bludotheque\b/],
  ['cinema', 'Cinéma', 'sorties', 'cinema_04', /\bcinema\b|\bcine\b|\bfilm\b/],
  ['musee', 'Musée', 'sorties', 'musee_04', /\bmusee\b|\bexpo\w*|\bgalerie\b|\bchateau\b|\bmonument\b/],
  ['aquarium', 'Aquarium', 'sorties', 'aquarium_01', /\baquarium\b|\bnausicaa\b|\boceanarium\b/],
  ['zoo', 'Zoo', 'sorties', 'zoo_01', /\bzoo\b|\ba la ferme\b|\bferme pedagogique\b|\banimaux\b|\bsafari\b|\bparc animalier\b/],
  ['spectacle', 'Spectacle', 'sorties', 'spectacle_04', /\bspectacle\b|\btheatre\b|\bconcert\b|\bcirque\b|\bmarionnettes?\b|\bopera\b|\bballet\b|\bguignol\b/],
  ['fete-foraine', 'Fête foraine', 'sorties', 'fete-foraine_01', /\bfete foraine\b|\bmanege\b|\bparc d'attractions?\b|\bdisneyland\b|\basterix\b|\bfoire\b/],
  ['bowling', 'Bowling', 'sorties', 'bowling_01', /\bbowling\b|\blaser ?game\b|\bescape game\b/],
  ['patinoire', 'Patinoire', 'sorties', 'patinoire_01', /\bpatin\w*|\bluge\b/],
  ['nature', 'Nature', 'sorties', 'nature_04', /\bnature\b|\bparc\b|\bsquare\b|\bforet\b|\brando\w*|\bbois\b|\bjardin\b|\bcueillette\b/],
  ['chocolat-chaud', 'Chocolat chaud', 'maison', 'chocolat-chaud_01', /\bchocolat chaud\b|\bgouter\b/],
  ['dimanche-pluvieux', 'Dimanche pluvieux', 'maison', 'dimanche-pluvieux_01', /\bpluie\b|\bpluvieux\b|\bjournee pyjama\b|\bpyjama\b/],
  ['decoration', 'Décoration', 'maison', 'decoration_01', /\bdeco\w*|\bamenagement\b|\brangement\b|\bikea\b/],
  ['cocooning', 'Soirée cocooning', 'maison', 'cocooning_01', /\bcocooning\b|\bcosy\b|\bplaid\b|\bsoiree tranquille\b/],
  ['train', 'Train', 'voyage', 'train_04', /\btrain\b|\btgv\b|\bgare\b|\bouigo\b|\beurostar\b/],
  ['avion', 'Avion', 'voyage', 'avion_01', /\bavion\b|\baeroport\b|\bvol\b|\borly\b|\broissy\b/],
  ['voiture', 'Trajet en voiture', 'voyage', 'voiture_01', /\broute\b|\bvoiture\b|\btrajet\b|\broad ?trip\b|\bcovoiturage\b/],
  ['hotel', 'Hôtel', 'voyage', 'hotel_01', /\bhotel\b|\bairbnb\b|\bgite\b|\bchambre d'hotes?\b/],
  ['montagne', 'Montagne', 'voyage', 'montagne_01', /\bmontagne\b|\bski\b|\bsports d'hiver\b|\balpes\b|\bchalet\b|\bneige\b/],
  ['mer', 'Mer', 'voyage', 'mer_01', /\bmer\b|\bplage\b|\bocean\b|\bbord de mer\b/],
  ['lac', 'Lac', 'voyage', 'lac_01', /\blac\b|\bannecy\b|\bbase de loisirs\b/],
  ['escapade-ville', 'Escapade en ville', 'voyage', 'escapade-ville_01', /\bweek-?end a\b|\bvisite de\b|\bcity ?trip\b|\bparis\b|\blondres\b|\bbruxelles\b|\bamsterdam\b|\brome\b|\bbarcelone\b|\blille\b|\blyon\b/],
  // Les plus générales en dernier
  ['soiree-festive', 'Soirée festive', 'mariage', 'soiree-festive_01', /\bsoiree\b.*\b(fete|dansante|a theme|entre copines|entre amis)\b|\bfete\b|\bfiesta\b/],
  ['repas-familial', 'Repas familial', 'famille', 'repas-familial_01', /\brepas\b|\bdejeuner\b|\bdiner\b.*\b(famille|mamie|papi|chez)\b|\bcouscous\b|\bgalette\b|\bfamille\b|\bmamie\b|\bpapi\b|\bcousins?\b|\bcousines?\b/],
  ['valises', 'Valises', 'voyage', 'valises_01', /\bvalises?\b|\bvoyage\b|\bsejour\b|\bdepart\b|\bvacances\b/],
]

/** Ordre d'affichage dans le choix de couverture (celui de la sélection). */
const ORDRE = ['repas-familial', 'barbecue', 'raclette', 'brunch', 'pique-nique', 'peinture', 'pate-a-modeler', 'patisserie', 'jeux-de-societe', 'aire-de-jeux', 'dinosaures', 'espace', 'diner-amoureux', 'cafe-a-deux', 'promenade', 'cinema-maison', 'lecture', 'soins', 'shopping', 'cafe', 'coiffure', 'detente', 'bibliotheque', 'cinema', 'musee', 'aquarium', 'zoo', 'spectacle', 'nature', 'fete-foraine', 'marche-de-noel', 'bowling', 'patinoire', 'cocooning', 'chocolat-chaud', 'decoration', 'soiree-jeux', 'dimanche-pluvieux', 'noel', 'mariage', 'fiancailles', 'henne', 'soiree-festive', 'reception', 'fete-familiale', 'gateau-anniversaire', 'fete-enfants', 'anniversaire-adulte', 'train', 'avion', 'voiture', 'valises', 'hotel', 'montagne', 'mer', 'lac', 'escapade-ville', 'ramadan', 'iftar', 'suhoor', 'aid-el-adha', 'mosquee', 'omra', 'apprentissage-religieux', 'rentree', 'sortie-scolaire', 'spectacle-scolaire', 'reunion-parents', 'visite-familiale', 'aid-el-fitr', 'fete-ecole']

/** Clé du thème → libellé affiché (les 71 situations, dans l'ordre d'affichage). */
export const THEMES_PHOTO: Record<string, string> = Object.fromEntries(
  [...SITUATIONS].sort((a, b) => ORDRE.indexOf(a[0]) - ORDRE.indexOf(b[0])).map(([k, l]) => [k, l]))
/** Groupe de chaque thème, pour ranger le choix de couverture. */
export const GROUPE_THEME: Record<string, Groupe> = Object.fromEntries(SITUATIONS.map(([k, , g]) => [k, g]))
const PHOTO_THEME: Record<string, string> = Object.fromEntries(SITUATIONS.map(([k, , , f]) => [k, `bib:${f}`]))

/** Anciens thèmes (v1) devenus d'autres situations, ou sans photo (`null` : l'icône suffit). */
const ANCIENS_THEMES: Record<string, string | null> = {
  anniversaire: 'gateau-anniversaire', cosy: 'cocooning', couple: 'diner-amoureux', creatif: 'peinture',
  famille: 'repas-familial', voyage: 'valises', rdv: null, sante: null,
}
/** Les 48 photos de la v1 : toujours sur le disque, toujours lisibles. */
const ANCIENS_FICHIERS = new Set(['anniversaire', 'bibliotheque', 'cinema', 'cosy', 'couple', 'creatif', 'famille', 'mariage', 'musee', 'nature', 'ramadan', 'rdv', 'sante', 'spectacle', 'train', 'voyage']
  .flatMap(t => [1, 2, 3].map(n => `${t}_0${n}`)))

/** Thème actuel d'une clé (ancienne ou nouvelle) ; `undefined` si elle n'a pas de photo. */
export function themeActuel(theme: string | undefined | null): string | undefined {
  if (!theme) return undefined
  if (theme in THEMES_PHOTO) return theme
  const t = ANCIENS_THEMES[theme]
  return t ?? undefined
}

const REF = /^bib:([a-z]+(?:-[a-z]+)*)_(\d{2})$/

export const estBib = (photoId: string | undefined | null): photoId is string => !!photoId && photoId.startsWith('bib:')

/** Thème et numéro d'une référence qui existe (nouvelle ou ancienne), sinon null. */
export function lireRef(photoId: string): { theme: string; numero: number } | null {
  const m = REF.exec(photoId)
  if (!m) return null
  const nom = `${m[1]}_${m[2]}`
  if (PHOTO_THEME[m[1]] !== photoId && !ANCIENS_FICHIERS.has(nom)) return null
  return { theme: m[1], numero: Number(m[2]) }
}

/** La photo du thème (une seule depuis la v2) ; aucune pour un thème sans photo. */
export function photosDuTheme(theme: string | undefined | null): string[] {
  const t = themeActuel(theme)
  return t ? [PHOTO_THEME[t]] : []
}

/** Thème d'après le titre (texte déjà en minuscules et sans accents). */
export function themePhotoDuTexte(normalise: string): string | undefined {
  return SITUATIONS.find(([, , , , re]) => re.test(normalise))?.[0]
}

/** Adresse du fichier : miniature (240 px) dans le calendrier, 720 px pour la couverture. */
export function adresseBib(photoId: string, taille: TaillePhoto): string | null {
  const r = lireRef(photoId)
  if (!r) return null
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/'
  return `${base}photos/bib/${r.theme}_${String(r.numero).padStart(2, '0')}${taille === 'calendrier' ? '-mini' : ''}.webp`
}

/**
 * Photo à proposer à la création : celle du thème (une par situation depuis la
 * v2). `undefined` pour un thème sans photo (Administratif, Rendez-vous…).
 * La liste des événements reste en paramètre : elle servira si une situation
 * retrouve plusieurs photos (bibliothèque personnelle).
 */
export function choisirPhoto(theme: string, evenements: { photoId?: string; createdAt?: Date | string; deletedAt?: unknown }[]): string | undefined {
  const candidates = photosDuTheme(theme)
  if (!candidates.length) return undefined
  const derniere = new Map<string, number>(candidates.map(c => [c, -Infinity]))
  for (const e of evenements) {
    if (e.deletedAt || !e.photoId || !derniere.has(e.photoId)) continue
    const t = e.createdAt ? +new Date(e.createdAt) : 0
    if (t > derniere.get(e.photoId)!) derniere.set(e.photoId, t)
  }
  return candidates.reduce((meilleure, c) => (derniere.get(c)! < derniere.get(meilleure)! ? c : meilleure))
}

/**
 * Série répétée : la v1 faisait tourner 3 photos d'une occurrence à l'autre.
 * Depuis la v2 il n'y a qu'une photo par situation : chaque occurrence garde la
 * sienne. Une ancienne référence v1 continue de tourner parmi ses 3 fichiers.
 */
export function photoPourRang(photoId: string | undefined, rang: number): string | undefined {
  if (!estBib(photoId) || rang <= 0) return photoId
  const r = lireRef(photoId)
  if (!r || !ANCIENS_FICHIERS.has(`${r.theme}_${String(r.numero).padStart(2, '0')}`)) return photoId
  return `bib:${r.theme}_${String(((r.numero - 1 + rang) % 3) + 1).padStart(2, '0')}`
}

/** Point d'intérêt (photoCadrage, en %) ou ancien cadrage haut/centre/bas. */
export function positionCadrage(cadrage: { x: number; y: number } | undefined, ancien: string): string {
  if (!cadrage) return ancien
  const borne = (v: number) => Math.min(100, Math.max(0, Math.round(v)))
  return `${borne(cadrage.x)}% ${borne(cadrage.y)}%`
}
