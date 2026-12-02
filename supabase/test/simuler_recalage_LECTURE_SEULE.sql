-- ============================================================
-- FAMILY OS — Simulation de la remise à niveau des dates (script 008, section 3)
-- LECTURE SEULE : ne modifie rien. À lancer sur le VRAI projet avant 008.
-- Une ligne par table :
--   Lignes          : nombre total de lignes
--   À recaler       : dates qui seraient recalées sur data.updatedAt
--   Sans date app   : lignes sans data.updatedAt lisible (laissées telles quelles)
--   Dans le futur   : lignes dont la date recalée serait après maintenant
--                     (horloge d'appareil en avance : à corriger avant 008,
--                      sinon les modifications suivantes seraient refusées)
--   Plus ancienne   : date recalée la plus ancienne
-- ============================================================
DO $$
DECLARE
  t text;
  cible text := 'GREATEST((data->>''updatedAt'')::timestamptz, COALESCE(deleted_at, ''-infinity''::timestamptz))';
  iso text := 'data->>''updatedAt'' ~ ''^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}''';
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS simulation_008 (
    "Table" text, "Lignes" bigint, "À recaler" bigint, "Sans date app" bigint,
    "Dans le futur" bigint, "Plus ancienne" timestamptz);
  TRUNCATE simulation_008;
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.columns d
      ON d.table_schema = c.table_schema AND d.table_name = c.table_name AND d.column_name = 'data'
    WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND c.table_name <> 'sync_conflits'
  LOOP
    EXECUTE format(
      'INSERT INTO simulation_008
       SELECT %L,
              count(*),
              count(*) FILTER (WHERE %s AND updated_at IS DISTINCT FROM %s),
              count(*) FILTER (WHERE NOT (%s) OR data->>''updatedAt'' IS NULL),
              count(*) FILTER (WHERE %s AND %s > now() + interval ''5 minutes''),
              min(CASE WHEN %s THEN %s END)
       FROM %I', t, iso, cible, iso, iso, cible, iso, cible, t);
  END LOOP;
END;
$$;

SELECT * FROM simulation_008
UNION ALL
SELECT 'TOTAL', sum("Lignes"), sum("À recaler"), sum("Sans date app"), sum("Dans le futur"), min("Plus ancienne")
FROM simulation_008
ORDER BY 1;
