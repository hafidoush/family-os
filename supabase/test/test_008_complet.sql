-- PROJET DE TEST UNIQUEMENT : 008 mis à jour puis vérification (8 règles)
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

-- ============================================================
-- FAMILY OS — Vérification du script 008, sur le projet de TEST uniquement.
-- Prérequis : installer_projet_test.sql lancé, et un utilisateur de test créé
-- (Authentication → Users → Add user).
-- Résultat : un tableau « règle / résultat » (8 règles) avec OK ou ÉCHEC pour chaque règle.
-- Les lignes d'essai sont supprimées à la fin.
-- ============================================================

CREATE TEMP TABLE IF NOT EXISTS resultats_008 (ordre int, regle text, resultat text);
TRUNCATE resultats_008;

DO $$
DECLARE
  u uuid;
  r record;
  nb int;
  verifier boolean;
BEGIN
  SELECT id INTO u FROM auth.users ORDER BY created_at LIMIT 1;
  IF u IS NULL THEN
    RAISE EXCEPTION 'Crée d''abord un utilisateur de test (Authentication → Users → Add user).';
  END IF;
  DELETE FROM taches WHERE id LIKE 'essai-008-%';
  DELETE FROM sync_conflits WHERE record_id LIKE 'essai-008-%';

  -- Départ : une tâche modifiée le 1er décembre à 10h
  INSERT INTO taches (id, user_id, data, updated_at)
  VALUES ('essai-008-a', u, '{"titre":"v1"}', '2026-12-01T10:00:00Z');

  -- 1. Une version plus récente est acceptée, avec la date envoyée par l'appareil
  UPDATE taches SET data = '{"titre":"v2"}', updated_at = '2026-12-01T11:00:00Z' WHERE id = 'essai-008-a';
  SELECT * INTO r FROM taches WHERE id = 'essai-008-a';
  verifier := r.data->>'titre' = 'v2' AND r.updated_at = '2026-12-01T11:00:00Z';
  INSERT INTO resultats_008 VALUES (1, 'Version plus récente acceptée, date de l''appareil gardée', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 2. Une version plus ancienne est refusée et journalisée
  UPDATE taches SET data = '{"titre":"vieux","deviceId":"iphone"}', updated_at = '2026-12-01T09:00:00Z' WHERE id = 'essai-008-a';
  SELECT * INTO r FROM taches WHERE id = 'essai-008-a';
  SELECT count(*) INTO nb FROM sync_conflits WHERE record_id = 'essai-008-a' AND donnees_refusees->>'titre' = 'vieux' AND appareil = 'iphone';
  verifier := r.data->>'titre' = 'v2' AND r.updated_at = '2026-12-01T11:00:00Z' AND nb = 1;
  INSERT INTO resultats_008 VALUES (2, 'Version plus ancienne refusée et notée dans le journal', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 3. Un renvoi identique (même contenu, date plus ancienne) est ignoré sans faux conflit
  UPDATE taches SET data = '{"titre":"v2"}', updated_at = '2026-12-01T08:00:00Z' WHERE id = 'essai-008-a';
  SELECT count(*) INTO nb FROM sync_conflits WHERE record_id = 'essai-008-a';
  SELECT * INTO r FROM taches WHERE id = 'essai-008-a';
  verifier := nb = 1 AND r.updated_at = '2026-12-01T11:00:00Z';
  INSERT INTO resultats_008 VALUES (3, 'Renvoi identique ignoré, sans faux conflit', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 4. Envoi façon application (upsert) d'une vieille version : refusé aussi
  INSERT INTO taches (id, user_id, data, updated_at)
  VALUES ('essai-008-a', u, '{"titre":"vieux 2"}', '2026-12-01T07:00:00Z')
  ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;
  SELECT * INTO r FROM taches WHERE id = 'essai-008-a';
  SELECT count(*) INTO nb FROM sync_conflits WHERE record_id = 'essai-008-a';
  verifier := r.data->>'titre' = 'v2' AND nb = 2;
  INSERT INTO resultats_008 VALUES (4, 'Envoi de l''app (upsert) d''une vieille version refusé et journalisé', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 5. Une suppression plus récente est acceptée
  UPDATE taches SET deleted_at = '2026-12-01T12:00:00Z', updated_at = '2026-12-01T12:00:00Z' WHERE id = 'essai-008-a';
  SELECT * INTO r FROM taches WHERE id = 'essai-008-a';
  verifier := r.deleted_at IS NOT NULL;
  INSERT INTO resultats_008 VALUES (5, 'Suppression plus récente acceptée', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 6. Une ancienne version « vivante » ne ressuscite pas l'élément supprimé
  UPDATE taches SET data = '{"titre":"v2 bis"}', deleted_at = NULL, updated_at = '2026-12-01T11:30:00Z' WHERE id = 'essai-008-a';
  SELECT * INTO r FROM taches WHERE id = 'essai-008-a';
  verifier := r.deleted_at IS NOT NULL;
  INSERT INTO resultats_008 VALUES (6, 'Ancienne version vivante ne ressuscite pas un élément supprimé', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 7. Sans date envoyée : heure du serveur
  INSERT INTO taches (id, user_id, data) VALUES ('essai-008-b', u, '{"titre":"sans date"}');
  UPDATE taches SET data = '{"titre":"sans date 2"}', updated_at = NULL WHERE id = 'essai-008-b';
  SELECT * INTO r FROM taches WHERE id = 'essai-008-b';
  verifier := r.updated_at IS NOT NULL AND r.updated_at > now() - interval '1 minute';
  INSERT INTO resultats_008 VALUES (7, 'Sans date envoyée : heure du serveur', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- 8. La table produits (sans déclencheur avant 008) est protégée aussi
  DELETE FROM produits WHERE id LIKE 'essai-008-%';
  INSERT INTO produits (id, user_id, data, updated_at)
  VALUES ('essai-008-p', u, '{"nom":"récent"}', '2026-12-01T10:00:00Z');
  UPDATE produits SET data = '{"nom":"vieux"}', updated_at = '2026-12-01T09:00:00Z' WHERE id = 'essai-008-p';
  SELECT * INTO r FROM produits WHERE id = 'essai-008-p';
  SELECT count(*) INTO nb FROM sync_conflits WHERE record_id = 'essai-008-p' AND table_name = 'produits';
  verifier := r.data->>'nom' = 'récent' AND nb = 1;
  INSERT INTO resultats_008 VALUES (8, 'Produits protégés aussi (déclencheur ajouté)', CASE WHEN verifier THEN 'OK' ELSE 'ÉCHEC' END);

  -- Nettoyage des lignes d'essai
  DELETE FROM taches WHERE id LIKE 'essai-008-%';
  DELETE FROM produits WHERE id LIKE 'essai-008-%';
  DELETE FROM sync_conflits WHERE record_id LIKE 'essai-008-%';
END;
$$;

SELECT regle AS "Règle", resultat AS "Résultat" FROM resultats_008 ORDER BY ordre;
