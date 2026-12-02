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
