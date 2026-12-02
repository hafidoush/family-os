-- ============================================================
-- FAMILY OS — Vérification après 008 sur le VRAI projet (LECTURE SEULE)
-- Attendu : 39 tables « nouvelle règle », 0 « ancienne règle »,
-- 0 table sans déclencheur, journal présent, 0 conflit.
-- ============================================================
WITH tables_sync AS (
  SELECT c.table_name
  FROM information_schema.columns c
  JOIN information_schema.columns d
    ON d.table_schema = c.table_schema AND d.table_name = c.table_name AND d.column_name = 'data'
  WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND c.table_name <> 'sync_conflits'
), regles AS (
  SELECT ts.table_name,
         bool_or(p.prosrc LIKE '%sync_conflits%')            AS nouvelle,
         bool_or(p.prosrc LIKE '%NEW.updated_at = now()%')   AS ancienne,
         count(p.oid)                                        AS nb
  FROM tables_sync ts
  LEFT JOIN pg_trigger tg ON tg.tgrelid = format('public.%I', ts.table_name)::regclass AND NOT tg.tgisinternal
  LEFT JOIN pg_proc p ON p.oid = tg.tgfoid
  GROUP BY ts.table_name
)
SELECT 'Tables synchronisées' AS "Vérification", count(*)::text AS "Résultat" FROM regles
UNION ALL SELECT 'Nouvelle règle', count(*) FILTER (WHERE nouvelle)::text FROM regles
UNION ALL SELECT 'Ancienne règle', count(*) FILTER (WHERE ancienne AND NOT nouvelle)::text FROM regles
UNION ALL SELECT 'Sans déclencheur', coalesce(string_agg(table_name, ', ') FILTER (WHERE nb = 0), 'aucune') FROM regles
UNION ALL SELECT 'Journal des conflits présent', (to_regclass('public.sync_conflits') IS NOT NULL)::text
UNION ALL SELECT 'Conflits notés', (SELECT count(*) FROM sync_conflits)::text;
