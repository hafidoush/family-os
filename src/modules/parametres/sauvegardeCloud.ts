/**
 * Lancement de la sauvegarde du cloud, avec un état gardé hors du composant :
 * si l'écran Paramètres se recharge pendant la lecture, la progression et le
 * message final restent affichés. La sauvegarde n'échoue jamais en silence.
 */
import { useSyncExternalStore } from 'react'
import { supabase } from '../../core/supabase/client'
import { TABLE_MAP } from '../../core/sync/syncService'
import { backupFileName } from '../../core/backup/backupFormat'
import { exportCloud } from '../../core/backup/cloudBackup'
import { telecharger } from '../../core/backup/backupService'

interface EtatSauvegardeCloud {
  enCours: boolean
  message: string
}

let etat: EtatSauvegardeCloud = { enCours: false, message: '' }
const abonnes = new Set<() => void>()

function maj(nouvel: EtatSauvegardeCloud) {
  etat = nouvel
  abonnes.forEach(f => f())
}

export function useEtatSauvegardeCloud(): EtatSauvegardeCloud {
  return useSyncExternalStore(
    f => { abonnes.add(f); return () => abonnes.delete(f) },
    () => etat,
  )
}

export async function lancerSauvegardeCloud(): Promise<void> {
  if (etat.enCours) return
  maj({ enCours: true, message: 'Lecture du cloud…' })
  let message: string
  try {
    const { backup, resume } = await exportCloud(supabase, TABLE_MAP, (i, n, table) => {
      maj({ enCours: true, message: `Lecture du cloud : table ${i} sur ${n} (${table})…` })
    })
    telecharger(backupFileName('cloud'), JSON.stringify(backup))
    const elements = resume.reduce((s, r) => s + r.lignes, 0)
    const supprimees = resume.reduce((s, r) => s + r.supprimees, 0)
    const ignorees = backup.avertissements ?? []
    message = `Sauvegarde du cloud téléchargée : ${resume.length} tables, ${elements} éléments, dont ${supprimees} marqués supprimés.`
    if (ignorees.length) {
      message += ` ${ignorees.length} table(s) absente(s) ou illisible(s), signalée(s) dans le fichier : ${ignorees.map(a => a.table).join(', ')}.`
    }
    console.info('[sauvegarde cloud]', message, ignorees)
  } catch (err) {
    message = `La sauvegarde du cloud a échoué : ${err instanceof Error ? err.message : String(err)}`
    console.error('[sauvegarde cloud]', err)
  }
  maj({ enCours: false, message })
}
