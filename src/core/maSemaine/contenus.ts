/**
 * « Ma semaine » — textes du prototype, repris tels quels.
 * (Les blocs de la journée sont dans modeles.ts, modifiables dans Paramètres.)
 */
export type Meteo = 'sun' | 'cold' | 'drizzle' | 'rain'
export const METEOS: { cle: Meteo; icone: string; libelle: string }[] = [
  { cle: 'sun', icone: 'sun', libelle: 'Beau' },
  { cle: 'cold', icone: 'cloudsun', libelle: 'Froid sec' },
  { cle: 'drizzle', icone: 'drizzle', libelle: 'Petite pluie' },
  { cle: 'rain', icone: 'storm', libelle: 'Grosse pluie' },
]

/** Activité de « Se dépenser » (école) ou « Grande sortie » (maison), selon la météo. */
export const SORTIE_METEO: Record<Meteo, { ecole: [string, string]; maison: [string, string] }> = {
  sun: { ecole: ['Parc à côté de l’école', 'Directement en sortant, goûter emporté. Courir, grimper, sauter.'], maison: ['Le grand parc (15 min en voiture)', 'Il ferme à 18 h. Courir, grimper, toboggans.'] },
  cold: { ecole: ['Retour à trottinette, puis jardin', 'Le chemin le plus long, puis ballon dans le jardin.'], maison: ['Trottinette ou vélo, puis jardin', 'Bien couverts, bonnet et gants.'] },
  drizzle: { ecole: ['Flaques au jardin', 'Bottes et vêtements de pluie. 20 minutes suffisent, ils adorent.'], maison: ['Balade sous la pluie', 'Bottes, flaques, feuilles mortes à ramasser.'] },
  rain: { ecole: ['Jeux qui bougent à la maison', 'La boîte « jours de pluie » : 30 minutes, avant 17 h 30.'], maison: ['Jeux qui bougent à la maison', 'Parcours de coussins, danse, cache-cache, yoga des animaux.'] },
}

/** Ménage du quotidien, quand le module Ménage n'a rien choisi pour aujourd'hui. */
export const MENAGE_QUOTIDIEN = ['Étendre la machine du matin', 'Plier et ranger celle de la veille', 'Tour de rangement en haut et en bas, avec un panier', 'Sols de la cuisine et des pièces de vie']

/** Zone du jour (titre court du bloc), lundi = 1 … vendredi = 5. Pas de zone le mercredi ni le week-end. */
export const ZONES_PAR_DEFAUT: Record<string, string> = { '1': 'Cuisine', '2': 'Salles de bain', '4': 'Chambres et draps', '5': 'Salon et entrée' }

export const ROUTINE_COUCHER: [string, string, string][] = [
  ['19 h 30', 'L’annonce', '« Encore un tour, et après on range. » Un minuteur visible.'],
  ['19 h 35', 'Ranger en musique', 'Toujours la même chanson courte. Quand elle s’arrête, c’est fini.'],
  ['19 h 40', 'Salle de bain', 'Pyjama, dents, pipi, dernier verre d’eau.'],
  ['19 h 50', 'Les deux histoires', 'Grande lumière éteinte. Chacun choisit une histoire.'],
  ['20 h 10', 'Le moment doux', 'Un câlin, une invocation ou la même phrase chaque soir.'],
  ['', 'Lumière éteinte', 'Seule la petite veilleuse. Tu t’installes sur la chaise.'],
]

export const PHRASE_FIN = 'Les heures sont des repères, pas des obligations. Une journée qui déborde n’est pas une journée ratée.'

/** Repères (Espaces › Routines) */
export const REPERES_MENAGE = {
  quotidien: [['8 h 30', 'lancer la machine, vider le lave-vaisselle'], ['13 h 30', 'étendre, plier la machine de la veille, tour de rangement en haut et en bas, sols des pièces de vie'], ['Soir', 'rangement en musique avec les enfants, lave-vaisselle lancé']] as [string, string][],
  zones: [['Lundi', 'Cuisine en profondeur : plans, frigo, plaques'], ['Mardi', 'Salles de bain et toilettes'], ['Jeudi', 'Chambres et draps'], ['Vendredi', 'Salon et entrée, liste de courses'], ['Mer., sam., dim.', 'Pas de zone. Seulement le quotidien, avec les enfants.']] as [string, string][],
  note: 'Le quotidien garde la maison vivable. La zone du jour fait qu’en une semaine, toute la maison a eu son grand nettoyage.',
}
const V = (q: string) => `https://www.vinted.fr/catalog?search_text=${q}`
export const BOITE_PLUIE = {
  objets: [
    ['Tunnel de jeu pliable', V('tunnel%20enfant'), 'ramper, se cacher, parcours'],
    ['Pierres d’équilibre (pierres de rivière)', V('pierres%20equilibre%20enfant'), 'sauter de pierre en pierre, « le sol est de la lave »'],
    ['Modules de motricité en mousse', V('modules%20motricit%C3%A9%20mousse'), 'construire des parcours, grimper, rouler'],
    ['Mini trampoline avec barre', V('trampoline%20enfant%20barre'), 'se défouler en 5 minutes'],
    ['Parachute arc-en-ciel', V('parachute%20jeu%20enfant'), 'jeux à deux avec toi, faire voler des balles'],
    ['Planche d’équilibre incurvée', V('planche%20equilibre%20enfant'), 'se balancer, pont, toboggan'],
    ['Cerceaux', V('cerceau%20enfant'), 'sauter dedans, marelle géante'],
    ['Balles lestées (sacs de grains)', V('balles%20lest%C3%A9es'), 'viser dans un panier ou un cerceau'],
    ['Quilles enfant', V('quilles%20enfant'), 'bowling dans le couloir'],
    ['Twister junior', V('twister'), 'bouger en suivant les couleurs'],
    ['Cartes de yoga pour enfants', V('cartes%20yoga%20enfant'), 'postures d’animaux, retour au calme'],
    ['Tapis de marelle', V('tapis%20marelle'), 'compter en sautant : sport et nombres en même temps'],
  ] as [string, string, string][],
  noteObjets: 'Touche un nom pour lancer la recherche sur Vinted. Commence par 3 ou 4 objets, pas tout d’un coup. Range-les dans la boîte et sors-la seulement les jours de pluie : l’effet nouveauté dure plus longtemps.',
  sansAcheter: ['Le sol est de la lave : passer d’un coussin à l’autre', 'Statues musicales : on danse, on se fige quand la musique s’arrête', 'Le ballon de baudruche ne doit pas toucher le sol', 'Cache-cache, ou chasse au trésor avec des indices dessinés', 'Course de cuillères avec une balle de ping-pong', 'Jacques a dit, avec des mouvements qui font bouger', 'Déménageurs : transporter tous les coussins d’une pièce à l’autre, chrono', 'Yoga des animaux : la grenouille, le chat, le flamant rose'],
  noteFin: 'Toujours avant 17 h 30, puis on finit par le yoga ou une histoire pour redescendre.',
}
export const CHAMBRE = [
  'Veilleuse orange ou rouge, très faible, posée au sol et tournée vers le mur.',
  'Encore trop clair : une petite lumière dans le couloir, porte entrouverte.',
  'Rideaux occultants, 18 à 20 °C, pas d’écran, un doudou chacun.',
]
