-- PROJET DE TEST UNIQUEMENT : 010 puis vérification
-- ============================================================
-- FAMILY OS — 010 : éléments des modules d'événement (Agenda, prototype)
-- Valises, À préparer, Invités, Idées & déco, Programme, Budget.
-- (La checklist reste dans taches, les courses dans courses_items.)
--
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- D'ABORD sur le projet de TEST, puis sur le vrai projet après sauvegarde,
-- et AVANT la mise en ligne de l'app qui s'en sert.
-- Le script peut être relancé sans risque. Il ne touche à aucune autre table.
-- ============================================================
CREATE TABLE IF NOT EXISTS elements_evenement (
  id          text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

ALTER TABLE elements_evenement ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "elements_evenement: les siens" ON elements_evenement;
CREATE POLICY "elements_evenement: les siens" ON elements_evenement
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS elements_evenement_user_idx ON elements_evenement(user_id, updated_at);

-- Même règle de dates que les autres tables (script 008) : date de l'appareil,
-- version plus ancienne refusée et notée dans le journal des conflits
DROP TRIGGER IF EXISTS elements_evenement_set_updated_at ON elements_evenement;
CREATE TRIGGER elements_evenement_set_updated_at
  BEFORE UPDATE ON elements_evenement
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Temps réel, comme les autres tables synchronisées
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE elements_evenement;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- FAMILY OS — Vérification du script 010 (LECTURE SEULE)
SELECT 'Table elements_evenement présente' AS "Vérification", (to_regclass('public.elements_evenement') IS NOT NULL)::text AS "Résultat"
UNION ALL SELECT 'Protection RLS active', coalesce((SELECT relrowsecurity::text FROM pg_class WHERE oid = to_regclass('public.elements_evenement')), 'absent')
UNION ALL SELECT 'Règle d''accès', count(*)::text FROM pg_policies WHERE tablename = 'elements_evenement'
UNION ALL SELECT 'Déclencheur de dates (nouvelle règle)', (count(*) = 1)::text FROM pg_trigger tg JOIN pg_proc p ON p.oid = tg.tgfoid
  WHERE tg.tgrelid = to_regclass('public.elements_evenement') AND p.prosrc LIKE '%sync_conflits%'
UNION ALL SELECT 'Temps réel', (count(*) = 1)::text FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'elements_evenement';
