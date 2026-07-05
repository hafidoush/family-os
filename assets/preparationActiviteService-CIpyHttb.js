import{a}from"./index-BcJuW9Ll.js";function r(i){return`Tu es un assistant spécialisé en activités Montessori pour enfants de 2 à 5 ans.
À partir du nom de l'activité : "${i}"

Génère une fiche complète en JSON strict, sans markdown, sans texte avant ou après :
{
  "objectifPedagogique": "...",
  "materiel": "item1\\nitem2\\nitem3",
  "instructions": "1. Étape...\\n2. Étape...\\n3. Étape...",
  "preparationTexte": "...",
  "preparationDelaiJours": 0,
  "preparationUrgence": "immediate",
  "dureeEstimee": 20,
  "ageMin": 24,
  "ageMax": 60,
  "difficulte": "Facile"
}

Règles :
- materiel : un élément par ligne, sans tirets ni puces
- instructions : numérotées, une étape par ligne
- difficulte : exactement "Facile", "Moyen" ou "Difficile"
- preparationDelaiJours : 0 si rien à préparer en amont, 1 si la veille, 3 si plusieurs jours avant
- preparationUrgence : "immediate", "veille" ou "plusieurs_jours"
- ageMin et ageMax en mois`}const n=["immediate","veille","plusieurs_jours"],s=["Facile","Moyen","Difficile"];async function u(i){const t=(await a(r(i),{model:"gpt-4o-mini",temperature:0,maxTokens:1024,jsonMode:!0})).replace(/```json\n?/g,"").replace(/```\n?/g,"").trim();let e;try{e=JSON.parse(t)}catch{e={}}return{objectifPedagogique:typeof e.objectifPedagogique=="string"?e.objectifPedagogique:"",materiel:typeof e.materiel=="string"?e.materiel:"",instructions:typeof e.instructions=="string"?e.instructions:"",preparationTexte:typeof e.preparationTexte=="string"?e.preparationTexte:"",preparationDelaiJours:Number.isFinite(e.preparationDelaiJours)?e.preparationDelaiJours:0,preparationUrgence:n.includes(e.preparationUrgence)?e.preparationUrgence:"immediate",dureeEstimee:Number.isFinite(e.dureeEstimee)?e.dureeEstimee:20,ageMin:Number.isFinite(e.ageMin)?e.ageMin:24,ageMax:Number.isFinite(e.ageMax)?e.ageMax:60,difficulte:s.includes(e.difficulte)?e.difficulte:"Facile"}}export{u as g};
