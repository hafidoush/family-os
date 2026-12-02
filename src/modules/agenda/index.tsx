/**
 * FAMILY OS — Agenda & Événements (prototype « Notre vie de famille »)
 * Tout l'affichage est une projection des modules (getAgendaItems) : rien n'est copié.
 * L'ancien Calendrier reste accessible à /calendrier.
 */
import { Route, Routes } from 'react-router-dom'
import { VueCalendrier } from './VueCalendrier'
import { FicheEvenement } from './FicheEvenement'
import { ZoneToast } from './commun'
import './agenda.css'

export default function AgendaModule() {
  return (
    <>
      <Routes>
        <Route index element={<VueCalendrier />} />
        <Route path="evenement/:id" element={<FicheEvenement />} />
        <Route path="*" element={<VueCalendrier />} />
      </Routes>
      <ZoneToast />
    </>
  )
}
