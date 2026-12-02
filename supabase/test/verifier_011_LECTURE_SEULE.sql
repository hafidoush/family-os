-- FAMILY OS — Vérification du script 011 (LECTURE SEULE)
SELECT 'Table modeles_journee présente' AS "Vérification", (to_regclass('public.modeles_journee') IS NOT NULL)::text AS "Résultat"
UNION ALL SELECT 'Protection RLS active', coalesce((SELECT relrowsecurity::text FROM pg_class WHERE oid = to_regclass('public.modeles_journee')), 'absent')
UNION ALL SELECT 'Règle d''accès', count(*)::text FROM pg_policies WHERE tablename = 'modeles_journee'
UNION ALL SELECT 'Déclencheur de dates (nouvelle règle)', (count(*) = 1)::text FROM pg_trigger tg JOIN pg_proc p ON p.oid = tg.tgfoid
  WHERE tg.tgrelid = to_regclass('public.modeles_journee') AND p.prosrc LIKE '%sync_conflits%'
UNION ALL SELECT 'Temps réel', (count(*) = 1)::text FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'modeles_journee';
