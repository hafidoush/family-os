-- ============================================================
-- FAMILY OS — Installation complète d'un projet Supabase de TEST
-- (scripts 001 à 008 à la suite). NE PAS lancer sur le vrai projet.
-- ============================================================

-- ──────────── 001_sync_tables.sql ────────────
-- ============================================================
-- FAMILY OS — Tables de synchronisation Supabase
-- Coller dans : Supabase Dashboard → SQL Editor → Run
--
-- Stratégie : chaque ligne = un enregistrement Dexie complet
--   id        → UUID de Dexie (PK)
--   user_id   → lié à auth.users (RLS)
--   data      → payload JSON complet de l'objet Dexie
--   updated_at → pour la sync incrémentale
--   deleted_at → soft delete (null = actif)
-- ============================================================


-- ── Fonction utilitaire : updated_at auto ────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ── 1. RECETTES ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS recettes (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE recettes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "recettes: own rows only" ON recettes
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS recettes_user_id_idx      ON recettes(user_id);
CREATE INDEX IF NOT EXISTS recettes_updated_at_idx   ON recettes(user_id, updated_at);
CREATE TRIGGER recettes_set_updated_at
  BEFORE UPDATE ON recettes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 2. RECETTES INGRÉDIENTS ──────────────────────────────────
CREATE TABLE IF NOT EXISTS recettes_ingredients (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE recettes_ingredients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "recettes_ingredients: own rows only" ON recettes_ingredients
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS recettes_ingredients_user_id_idx    ON recettes_ingredients(user_id);
CREATE INDEX IF NOT EXISTS recettes_ingredients_updated_at_idx ON recettes_ingredients(user_id, updated_at);
CREATE TRIGGER recettes_ingredients_set_updated_at
  BEFORE UPDATE ON recettes_ingredients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 3. MENUS ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS menus (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE menus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "menus: own rows only" ON menus
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS menus_user_id_idx    ON menus(user_id);
CREATE INDEX IF NOT EXISTS menus_updated_at_idx ON menus(user_id, updated_at);
CREATE TRIGGER menus_set_updated_at
  BEFORE UPDATE ON menus
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 4. MENU SLOTS ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS menu_slots (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE menu_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "menu_slots: own rows only" ON menu_slots
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS menu_slots_user_id_idx    ON menu_slots(user_id);
CREATE INDEX IF NOT EXISTS menu_slots_updated_at_idx ON menu_slots(user_id, updated_at);
CREATE TRIGGER menu_slots_set_updated_at
  BEFORE UPDATE ON menu_slots
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 5. COURSES ITEMS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS courses_items (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE courses_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "courses_items: own rows only" ON courses_items
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS courses_items_user_id_idx    ON courses_items(user_id);
CREATE INDEX IF NOT EXISTS courses_items_updated_at_idx ON courses_items(user_id, updated_at);
CREATE TRIGGER courses_items_set_updated_at
  BEFORE UPDATE ON courses_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 6. MEMBRES ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS membres (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE membres ENABLE ROW LEVEL SECURITY;
CREATE POLICY "membres: own rows only" ON membres
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS membres_user_id_idx    ON membres(user_id);
CREATE INDEX IF NOT EXISTS membres_updated_at_idx ON membres(user_id, updated_at);
CREATE TRIGGER membres_set_updated_at
  BEFORE UPDATE ON membres
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 7. ÉVÉNEMENTS ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS evenements (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE evenements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "evenements: own rows only" ON evenements
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS evenements_user_id_idx    ON evenements(user_id);
CREATE INDEX IF NOT EXISTS evenements_updated_at_idx ON evenements(user_id, updated_at);
CREATE TRIGGER evenements_set_updated_at
  BEFORE UPDATE ON evenements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 8. TÂCHES ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS taches (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE taches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "taches: own rows only" ON taches
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS taches_user_id_idx    ON taches(user_id);
CREATE INDEX IF NOT EXISTS taches_updated_at_idx ON taches(user_id, updated_at);
CREATE TRIGGER taches_set_updated_at
  BEFORE UPDATE ON taches
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ── 9. PENSÉES ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pensees (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE pensees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pensees: own rows only" ON pensees
  USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS pensees_user_id_idx    ON pensees(user_id);
CREATE INDEX IF NOT EXISTS pensees_updated_at_idx ON pensees(user_id, updated_at);
CREATE TRIGGER pensees_set_updated_at
  BEFORE UPDATE ON pensees
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ──────────── 002_sync_tables_suite.sql ────────────
-- ============================================================
-- FAMILY OS — Tables de synchronisation (suite)
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- ============================================================

-- ── 1. HUMEURS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS humeurs (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE humeurs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "humeurs: own rows only" ON humeurs USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS humeurs_user_updated_idx ON humeurs(user_id, updated_at);
CREATE TRIGGER humeurs_set_updated_at BEFORE UPDATE ON humeurs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 2. ACTIVITES ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activites (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE activites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "activites: own rows only" ON activites USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS activites_user_updated_idx ON activites(user_id, updated_at);
CREATE TRIGGER activites_set_updated_at BEFORE UPDATE ON activites FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 3. PLANIFICATIONS ACTIVITES ──────────────────────────────
CREATE TABLE IF NOT EXISTS planifications_activites (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE planifications_activites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "planifications_activites: own rows only" ON planifications_activites USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS planif_activites_user_updated_idx ON planifications_activites(user_id, updated_at);
CREATE TRIGGER planif_activites_set_updated_at BEFORE UPDATE ON planifications_activites FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 4. PIECES ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pieces (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE pieces ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pieces: own rows only" ON pieces USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS pieces_user_updated_idx ON pieces(user_id, updated_at);
CREATE TRIGGER pieces_set_updated_at BEFORE UPDATE ON pieces FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 5. PROJETS MAISON ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS projets_maison (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE projets_maison ENABLE ROW LEVEL SECURITY;
CREATE POLICY "projets_maison: own rows only" ON projets_maison USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS projets_maison_user_updated_idx ON projets_maison(user_id, updated_at);
CREATE TRIGGER projets_maison_set_updated_at BEFORE UPDATE ON projets_maison FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 6. SOUVENIRS ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS souvenirs (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE souvenirs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "souvenirs: own rows only" ON souvenirs USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS souvenirs_user_updated_idx ON souvenirs(user_id, updated_at);
CREATE TRIGGER souvenirs_set_updated_at BEFORE UPDATE ON souvenirs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 7. REUNIONS FAMILLE ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS reunions_famille (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE reunions_famille ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reunions_famille: own rows only" ON reunions_famille USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS reunions_famille_user_updated_idx ON reunions_famille(user_id, updated_at);
CREATE TRIGGER reunions_famille_set_updated_at BEFORE UPDATE ON reunions_famille FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 8. ROUTINES ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS routines (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE routines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "routines: own rows only" ON routines USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS routines_user_updated_idx ON routines(user_id, updated_at);
CREATE TRIGGER routines_set_updated_at BEFORE UPDATE ON routines FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 9. ROUTINE ITEMS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS routine_items (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE routine_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "routine_items: own rows only" ON routine_items USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS routine_items_user_updated_idx ON routine_items(user_id, updated_at);
CREATE TRIGGER routine_items_set_updated_at BEFORE UPDATE ON routine_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 10. ENFANTS ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS enfants (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE enfants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "enfants: own rows only" ON enfants USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS enfants_user_updated_idx ON enfants(user_id, updated_at);
CREATE TRIGGER enfants_set_updated_at BEFORE UPDATE ON enfants FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 11. NOTES ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notes (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "notes: own rows only" ON notes USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS notes_user_updated_idx ON notes(user_id, updated_at);
CREATE TRIGGER notes_set_updated_at BEFORE UPDATE ON notes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 12. SELF CARE ITEMS ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS self_care_items (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE self_care_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "self_care_items: own rows only" ON self_care_items USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS self_care_items_user_updated_idx ON self_care_items(user_id, updated_at);
CREATE TRIGGER self_care_items_set_updated_at BEFORE UPDATE ON self_care_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 13. SPORT SESSIONS ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS sport_sessions (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE sport_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sport_sessions: own rows only" ON sport_sessions USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS sport_sessions_user_updated_idx ON sport_sessions(user_id, updated_at);
CREATE TRIGGER sport_sessions_set_updated_at BEFORE UPDATE ON sport_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 14. CROISSANCE MESURES ───────────────────────────────────
CREATE TABLE IF NOT EXISTS croissance_mesures (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE croissance_mesures ENABLE ROW LEVEL SECURITY;
CREATE POLICY "croissance_mesures: own rows only" ON croissance_mesures USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS croissance_mesures_user_updated_idx ON croissance_mesures(user_id, updated_at);
CREATE TRIGGER croissance_mesures_set_updated_at BEFORE UPDATE ON croissance_mesures FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 15. SESSIONS PREPARATION ─────────────────────────────────
CREATE TABLE IF NOT EXISTS sessions_preparation (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE sessions_preparation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sessions_preparation: own rows only" ON sessions_preparation USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS sessions_preparation_user_updated_idx ON sessions_preparation(user_id, updated_at);
CREATE TRIGGER sessions_preparation_set_updated_at BEFORE UPDATE ON sessions_preparation FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 16. COMPETENCES ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS competences (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE competences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "competences: own rows only" ON competences USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS competences_user_updated_idx ON competences(user_id, updated_at);
CREATE TRIGGER competences_set_updated_at BEFORE UPDATE ON competences FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 17. COMPETENCES SUIVI ────────────────────────────────────
CREATE TABLE IF NOT EXISTS competences_suivi (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE competences_suivi ENABLE ROW LEVEL SECURITY;
CREATE POLICY "competences_suivi: own rows only" ON competences_suivi USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS competences_suivi_user_updated_idx ON competences_suivi(user_id, updated_at);
CREATE TRIGGER competences_suivi_set_updated_at BEFORE UPDATE ON competences_suivi FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 18. ELEMENTS RELIGION ────────────────────────────────────
CREATE TABLE IF NOT EXISTS elements_religion (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE elements_religion ENABLE ROW LEVEL SECURITY;
CREATE POLICY "elements_religion: own rows only" ON elements_religion USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS elements_religion_user_updated_idx ON elements_religion(user_id, updated_at);
CREATE TRIGGER elements_religion_set_updated_at BEFORE UPDATE ON elements_religion FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 19. WISHLIST ITEMS ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS wishlist_items (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE wishlist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wishlist_items: own rows only" ON wishlist_items USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS wishlist_items_user_updated_idx ON wishlist_items(user_id, updated_at);
CREATE TRIGGER wishlist_items_set_updated_at BEFORE UPDATE ON wishlist_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 20. ENVELOPPES ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS enveloppes (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE enveloppes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "enveloppes: own rows only" ON enveloppes USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS enveloppes_user_updated_idx ON enveloppes(user_id, updated_at);
CREATE TRIGGER enveloppes_set_updated_at BEFORE UPDATE ON enveloppes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 21. TRANSACTIONS ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transactions (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "transactions: own rows only" ON transactions USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS transactions_user_updated_idx ON transactions(user_id, updated_at);
CREATE TRIGGER transactions_set_updated_at BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 22. PROGRAMMES PEDAGOGIQUES ──────────────────────────────
CREATE TABLE IF NOT EXISTS programmes_pedagogiques (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE programmes_pedagogiques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "programmes_pedagogiques: own rows only" ON programmes_pedagogiques USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS programmes_pedagogiques_user_updated_idx ON programmes_pedagogiques(user_id, updated_at);
CREATE TRIGGER programmes_pedagogiques_set_updated_at BEFORE UPDATE ON programmes_pedagogiques FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── 23. ACTIVITES PROGRAMME ──────────────────────────────────
CREATE TABLE IF NOT EXISTS activites_programme (
  id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
);
ALTER TABLE activites_programme ENABLE ROW LEVEL SECURITY;
CREATE POLICY "activites_programme: own rows only" ON activites_programme USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS activites_programme_user_updated_idx ON activites_programme(user_id, updated_at);
CREATE TRIGGER activites_programme_set_updated_at BEFORE UPDATE ON activites_programme FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ──────────── 003_programmes_annuels.sql ────────────
-- ── Migration 003 : PROGRAMMES ANNUELS ──────────────────────────────────────
-- Synchronisation des parcours annuels générés par IA (ou manuels) entre appareils

CREATE TABLE IF NOT EXISTS programmes_annuels (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

ALTER TABLE programmes_annuels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "programmes_annuels: own rows only" ON programmes_annuels USING (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS programmes_annuels_user_updated_idx ON programmes_annuels(user_id, updated_at);
CREATE TRIGGER programmes_annuels_set_updated_at
  BEFORE UPDATE ON programmes_annuels
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ──────────── 004_produits.sql ────────────
create table if not exists public.produits (
  id          text primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  data        jsonb not null default '{}',
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

alter table public.produits enable row level security;

create policy "Users manage own produits"
  on public.produits for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ──────────── 005_categories.sql ────────────
-- ============================================================
-- FAMILY OS — Tables catégories (recettes + activités)
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- ============================================================

-- ── CATEGORIES RECETTES ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS categories_recettes (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE categories_recettes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "categories_recettes: own rows only" ON categories_recettes
  USING (user_id = auth.uid());
CREATE POLICY "categories_recettes: insert own" ON categories_recettes
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS categories_recettes_user_id_idx    ON categories_recettes(user_id);
CREATE INDEX IF NOT EXISTS categories_recettes_updated_at_idx ON categories_recettes(user_id, updated_at);
CREATE TRIGGER categories_recettes_set_updated_at
  BEFORE UPDATE ON categories_recettes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── CATEGORIES ACTIVITES ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS categories_activites (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE categories_activites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "categories_activites: own rows only" ON categories_activites
  USING (user_id = auth.uid());
CREATE POLICY "categories_activites: insert own" ON categories_activites
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS categories_activites_user_id_idx    ON categories_activites(user_id);
CREATE INDEX IF NOT EXISTS categories_activites_updated_at_idx ON categories_activites(user_id, updated_at);
CREATE TRIGGER categories_activites_set_updated_at
  BEFORE UPDATE ON categories_activites
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ──────────── 006_tags_categories_produits_evenements_details.sql ────────────
-- ============================================================
-- FAMILY OS — Tables manquantes : tags, categories_produits, evenements_details
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- ============================================================

-- ── TAGS ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS tags (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tags: own rows only" ON tags
  USING (user_id = auth.uid());
CREATE POLICY "tags: insert own" ON tags
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS tags_user_id_idx    ON tags(user_id);
CREATE INDEX IF NOT EXISTS tags_updated_at_idx ON tags(user_id, updated_at);
CREATE TRIGGER tags_set_updated_at
  BEFORE UPDATE ON tags
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── CATEGORIES PRODUITS ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS categories_produits (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE categories_produits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "categories_produits: own rows only" ON categories_produits
  USING (user_id = auth.uid());
CREATE POLICY "categories_produits: insert own" ON categories_produits
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS categories_produits_user_id_idx    ON categories_produits(user_id);
CREATE INDEX IF NOT EXISTS categories_produits_updated_at_idx ON categories_produits(user_id, updated_at);
CREATE TRIGGER categories_produits_set_updated_at
  BEFORE UPDATE ON categories_produits
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── EVENEMENTS DETAILS ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS evenements_details (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
ALTER TABLE evenements_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY "evenements_details: own rows only" ON evenements_details
  USING (user_id = auth.uid());
CREATE POLICY "evenements_details: insert own" ON evenements_details
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS evenements_details_user_id_idx    ON evenements_details(user_id);
CREATE INDEX IF NOT EXISTS evenements_details_updated_at_idx ON evenements_details(user_id, updated_at);
CREATE TRIGGER evenements_details_set_updated_at
  BEFORE UPDATE ON evenements_details
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ──────────── 007_sorties_personnelles.sql ────────────
-- ============================================================
-- FAMILY OS — Table sorties_personnelles
-- Coller dans : Supabase Dashboard → SQL Editor → Run
-- ============================================================

CREATE TABLE IF NOT EXISTS sorties_personnelles (
  id          text        PRIMARY KEY,
  user_id     uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data        jsonb       NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);

ALTER TABLE sorties_personnelles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sorties_personnelles: own rows only" ON sorties_personnelles
  USING (user_id = auth.uid());

CREATE POLICY "sorties_personnelles: insert own" ON sorties_personnelles
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS sorties_personnelles_user_id_idx    ON sorties_personnelles(user_id);
CREATE INDEX IF NOT EXISTS sorties_personnelles_updated_at_idx ON sorties_personnelles(user_id, updated_at);

CREATE TRIGGER sorties_personnelles_set_updated_at
  BEFORE UPDATE ON sorties_personnelles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ──────────── 008_updated_at_client_et_conflits.sql ────────────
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
