/** Photo d'un événement, ou la couleur et l'icône de sa catégorie (photo absente ou hors ligne). */
import { useEffect, useState } from 'react'
import { adressePhoto, type TaillePhoto } from '../../core/photos/photosEvenements'
import type { CategorieEvenement } from '../../shared/types'
import { IconeCategorie, fondCategorie } from './Pastille'

export function PhotoEvenement({ photoId, categorie, taille, tailleIcone = 18, className }: {
  photoId?: string; categorie: CategorieEvenement; taille: TaillePhoto; tailleIcone?: number; className?: string
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [echec, setEchec] = useState(false)
  useEffect(() => {
    let actif = true
    setUrl(null); setEchec(false)
    if (photoId) adressePhoto(photoId, taille).then(u => { if (actif) setUrl(u) }).catch(() => {})
    return () => { actif = false }
  }, [photoId, taille])

  if (url && !echec) {
    return <img className={className} src={url} alt="" loading="lazy" onError={() => setEchec(true)} style={{ objectFit: 'cover' }} />
  }
  return (
    <span className={className} style={{ ...fondCategorie(categorie), display: 'grid', placeItems: 'center' }}>
      <IconeCategorie categorie={categorie} taille={tailleIcone} />
    </span>
  )
}
