-- ============================================================
-- FAMILY OS — 011 : modèles de journée (« Ma semaine » dans l'Agenda)
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- D'ABORD sur le projet de TEST, puis sur le vrai projet après sauvegarde,
-- et AVANT la mise en ligne de l'app qui s'en sert.
-- Le script peut être relancé sans risque. Il ne touche à aucune autre table.
-- ============================================================
CREATE TABLE IF NOT EXISTS modeles_journee (
  id          text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

ALTER TABLE modeles_journee ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "modeles_journee: les siens" ON modeles_journee;
CREATE POLICY "modeles_journee: les siens" ON modeles_journee
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS modeles_journee_user_idx ON modeles_journee(user_id, updated_at);

-- Même règle de dates que les autres tables (script 008)
DROP TRIGGER IF EXISTS modeles_journee_set_updated_at ON modeles_journee;
CREATE TRIGGER modeles_journee_set_updated_at
  BEFORE UPDATE ON modeles_journee
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE modeles_journee;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
