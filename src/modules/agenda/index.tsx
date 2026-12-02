/**
 * FAMILY OS — Agenda & Événements (prototype « Notre vie de famille »)
 * Tout l'affichage est une projection des modules (getAgendaItems) : rien n'est copié.
 * L'ancien Calendrier reste accessible à /calendrier.
 */
import { Route, Routes } from 'react-router-dom'
import { VueCalendrier } from './VueCalendrier'
import { FicheEvenement } from './FicheEvenement'
import { VueModule, VueValise } from './Modules'
import { PageJour } from './PageJour'
import { VueEvenements } from './VueEvenements'
import './agenda.css'

export default function AgendaModule() {
  return (
    <>
      <Routes>
        <Route index element={<VueCalendrier />} />
        <Route path="evenements" element={<VueEvenements />} />
        <Route path="jour/:date" element={<PageJour />} />
        <Route path="evenement/:id" element={<FicheEvenement />} />
        <Route path="evenement/:id/valises/:who" element={<VueValise />} />
        <Route path="evenement/:id/:module" element={<VueModule />} />
        <Route path="*" element={<VueCalendrier />} />
      </Routes>
    </>
  )
}
