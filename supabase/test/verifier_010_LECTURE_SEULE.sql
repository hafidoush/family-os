-- FAMILY OS — Vérification du script 010 (LECTURE SEULE)
SELECT 'Table elements_evenement présente' AS "Vérification", (to_regclass('public.elements_evenement') IS NOT NULL)::text AS "Résultat"
UNION ALL SELECT 'Protection RLS active', coalesce((SELECT relrowsecurity::text FROM pg_class WHERE oid = to_regclass('public.elements_evenement')), 'absent')
UNION ALL SELECT 'Règle d''accès', count(*)::text FROM pg_policies WHERE tablename = 'elements_evenement'
UNION ALL SELECT 'Déclencheur de dates (nouvelle règle)', (count(*) = 1)::text FROM pg_trigger tg JOIN pg_proc p ON p.oid = tg.tgfoid
  WHERE tg.tgrelid = to_regclass('public.elements_evenement') AND p.prosrc LIKE '%sync_conflits%'
UNION ALL SELECT 'Temps réel', (count(*) = 1)::text FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'elements_evenement';
