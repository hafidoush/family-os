-- ============================================================
-- FAMILY OS — 009 : espace photos des événements (phase 1, étape 8)
--
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- D'ABORD sur le projet de TEST, puis sur le vrai projet après sauvegarde.
-- Le script peut être relancé sans risque. Il ne touche à aucune table.
--
-- Un espace privé « evenements » dans Supabase Storage :
--   - chaque utilisatrice ne voit que son propre dossier (<son id>/…) ;
--   - images seulement (jpeg, png, webp), 5 Mo au plus par fichier ;
--   - l'app y range deux tailles par photo : 300 px (calendrier) et
--     1 200 px (couverture), redimensionnées dans le navigateur.
-- ============================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('evenements', 'evenements', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

DROP POLICY IF EXISTS "evenements: lire ses photos" ON storage.objects;
CREATE POLICY "evenements: lire ses photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'evenements' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "evenements: ajouter ses photos" ON storage.objects;
CREATE POLICY "evenements: ajouter ses photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'evenements' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "evenements: remplacer ses photos" ON storage.objects;
CREATE POLICY "evenements: remplacer ses photos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'evenements' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'evenements' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "evenements: retirer ses photos" ON storage.objects;
CREATE POLICY "evenements: retirer ses photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'evenements' AND (storage.foldername(name))[1] = auth.uid()::text);
