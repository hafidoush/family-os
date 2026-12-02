-- ============================================================
-- FAMILY OS — 008 : date de modification fiable + journal des conflits
-- (phase 1, étape 4 — validée le 30/11/2026)
--
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- D'ABORD sur le projet de TEST, puis sur le vrai projet après sauvegarde.
-- Le script peut être relancé sans risque (idempotent).
--
-- Avant : à chaque mise à jour, la fonction set_updated_at remplaçait la date
-- envoyée par l'appareil par l'heure du serveur. Une vieille version renvoyée
-- tard (appareil resté hors ligne) devenait « la plus récente » et écrasait une
-- modification plus récente faite sur l'autre appareil.
--
-- Après :
--   - la date envoyée par l'appareil est gardée (heure du serveur seulement si
--     aucune date n'est envoyée) ;
--   - une version plus ANCIENNE que celle déjà enregistrée est refusée : la
--     ligne n'est pas modifiée, et la version refusée est copiée dans le
--     journal sync_conflits, consultable dans l'app (Paramètres) ;
--   - une version de même date est acceptée (renvoi identique sans effet).
--
-- Toutes les tables utilisent la même fonction set_updated_at : la remplacer
-- corrige toutes les tables d'un coup, sans toucher à leurs données.
-- ============================================================

-- ── 1. Journal des conflits ─────────────────────────────────
CREATE TABLE IF NOT EXISTS sync_conflits (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  table_name       text        NOT NULL,
  record_id        text        NOT NULL,
  date_refusee     timestamptz,
  date_gardee      timestamptz,
  donnees_refusees jsonb,
  donnees_gardees  jsonb,
  appareil         text,
  cree_le          timestamptz NOT NULL DEFAULT now(),
  vu               boolean     NOT NULL DEFAULT false
);

ALTER TABLE sync_conflits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sync_conflits: lecture" ON sync_conflits;
CREATE POLICY "sync_conflits: lecture" ON sync_conflits
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "sync_conflits: marquer vu" ON sync_conflits;
CREATE POLICY "sync_conflits: marquer vu" ON sync_conflits
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS sync_conflits_user_idx ON sync_conflits(user_id, cree_le DESC);

-- ── 2. Nouvelle fonction set_updated_at ─────────────────────
-- SECURITY DEFINER : elle peut écrire dans sync_conflits (aucune politique
-- d'insertion n'est ouverte aux utilisateurs).
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Remise à niveau des dates (section 3 de ce script) : on laisse passer
  IF current_setting('family_os.alignement', true) = 'oui' THEN
    RETURN NEW;
  END IF;

  -- Aucune date envoyée : heure du serveur (ancien comportement)
  IF NEW.updated_at IS NULL THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- Renvoi identique (l'app renvoie régulièrement tout son contenu) : rien à
  -- faire, et surtout pas de faux conflit dans le journal
  IF NEW.data IS NOT DISTINCT FROM OLD.data AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at
     AND NEW.updated_at <= OLD.updated_at THEN
    RETURN NULL;
  END IF;

  -- Version plus ancienne que celle enregistrée : refusée et journalisée
  IF OLD.updated_at IS NOT NULL AND NEW.updated_at < OLD.updated_at THEN
    INSERT INTO sync_conflits (user_id, table_name, record_id, date_refusee, date_gardee,
                               donnees_refusees, donnees_gardees, appareil)
    VALUES (OLD.user_id, TG_TABLE_NAME, OLD.id, NEW.updated_at, OLD.updated_at,
            NEW.data, OLD.data, NEW.data->>'deviceId');
    RETURN NULL;  -- la ligne n'est pas modifiée
  END IF;

  -- Sinon : la date envoyée par l'appareil est gardée telle quelle
  RETURN NEW;
END;
$$;

-- ── 3. Remise à niveau des dates (une seule fois) ───────────
-- Jusqu'ici, updated_at valait l'heure du dernier ENVOI (l'ancienne fonction la
-- réécrivait), pas celle de la dernière MODIFICATION. On la recale sur la date
-- de modification enregistrée par l'appareil dans les données (data.updatedAt),
-- pour que la comparaison « plus récent / plus ancien » soit juste.
-- Le contenu (data, deleted_at) n'est pas modifié.
DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  PERFORM set_config('family_os.alignement', 'oui', true);  -- le temps de ce bloc seulement
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.columns d
      ON d.table_schema = c.table_schema AND d.table_name = c.table_name AND d.column_name = 'data'
    WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND c.table_name <> 'sync_conflits'
  LOOP
    -- Pour une ligne supprimée, la date gardée est la plus récente des deux
    -- (modification ou suppression) : une ancienne version ne peut pas la ressusciter.
    EXECUTE format(
      'UPDATE %I SET updated_at = GREATEST((data->>''updatedAt'')::timestamptz, COALESCE(deleted_at, ''-infinity''::timestamptz))
         WHERE data->>''updatedAt'' ~ ''^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}''
           AND updated_at IS DISTINCT FROM GREATEST((data->>''updatedAt'')::timestamptz, COALESCE(deleted_at, ''-infinity''::timestamptz))', t);
    GET DIAGNOSTICS n = ROW_COUNT;
    RAISE NOTICE '% : % date(s) recalée(s)', t, n;
  END LOOP;
  -- Fin de la remise à niveau : la nouvelle règle s'applique de nouveau tout de
  -- suite (même si d'autres instructions suivent dans la même exécution)
  PERFORM set_config('family_os.alignement', 'non', true);
END;
$$;

-- ── 4. Tables sans déclencheur ──────────────────────────────
-- Constaté le 02/12/2026 sur le vrai projet : « produits » et
-- « programmes_annuels » n'avaient aucun déclencheur, donc aucune protection
-- contre une version plus ancienne. On le pose sur toute table synchronisée
-- qui n'en a pas (les autres ne sont pas touchées).
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.columns d
      ON d.table_schema = c.table_schema AND d.table_name = c.table_name AND d.column_name = 'data'
    WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND c.table_name <> 'sync_conflits'
      AND NOT EXISTS (
        SELECT 1 FROM pg_trigger tg
        JOIN pg_proc p ON p.oid = tg.tgfoid
        WHERE tg.tgrelid = format('public.%I', c.table_name)::regclass
          AND p.proname = 'set_updated_at' AND NOT tg.tgisinternal)
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
                   t || '_set_updated_at', t);
    RAISE NOTICE '% : déclencheur ajouté', t;
  END LOOP;
END;
$$;
