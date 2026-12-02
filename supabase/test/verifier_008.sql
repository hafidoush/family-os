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
