-- PROJET DE TEST UNIQUEMENT : 009 puis vérification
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

-- ============================================================
-- FAMILY OS — Vérification du script 009 (LECTURE SEULE)
-- Attendu : espace privé, 5 Mo, 3 formats, 4 règles d'accès.
-- ============================================================
SELECT 'Espace « evenements » présent' AS "Vérification",
       (count(*) = 1)::text AS "Résultat"
  FROM storage.buckets WHERE id = 'evenements'
UNION ALL
SELECT 'Espace privé (non public)', coalesce((SELECT (NOT public)::text FROM storage.buckets WHERE id = 'evenements'), 'absent')
UNION ALL
SELECT 'Taille maximale (Mo)', coalesce((SELECT (file_size_limit / 1048576)::text FROM storage.buckets WHERE id = 'evenements'), 'absent')
UNION ALL
SELECT 'Formats acceptés', coalesce((SELECT array_to_string(allowed_mime_types, ', ') FROM storage.buckets WHERE id = 'evenements'), 'absent')
UNION ALL
SELECT 'Règles d''accès (4 attendues)', count(*)::text
  FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'evenements:%'
UNION ALL
SELECT 'Chaque règle limitée à son propre dossier',
       (count(*) FILTER (WHERE coalesce(qual, '') || coalesce(with_check, '') LIKE '%auth.uid()%') = count(*))::text
  FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'evenements:%';
