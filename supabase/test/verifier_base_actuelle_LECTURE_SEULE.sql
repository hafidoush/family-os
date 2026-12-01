-- ============================================================
-- FAMILY OS — État actuel de la base (LECTURE SEULE : ne modifie rien)
-- À lancer sur le VRAI projet, avant l'étape 4.
-- Résultat : une ligne par table synchronisée, avec son déclencheur et la
-- règle actuellement appliquée par la fonction set_updated_at.
-- ============================================================
SELECT
  t.event_object_table                                         AS "Table",
  t.trigger_name                                               AS "Déclencheur",
  CASE WHEN p.prosrc LIKE '%NEW.updated_at = now()%'
       THEN 'réécrit la date (ancienne règle)'
       WHEN p.prosrc LIKE '%sync_conflits%'
       THEN 'date de l''appareil + journal (nouvelle règle)'
       ELSE 'autre' END                                        AS "Règle actuelle",
  (SELECT to_regclass('public.sync_conflits') IS NOT NULL)     AS "Journal présent"
FROM information_schema.triggers t
JOIN pg_trigger tg ON tg.tgname = t.trigger_name
JOIN pg_proc p ON p.oid = tg.tgfoid
WHERE t.trigger_schema = 'public'
ORDER BY 1;
