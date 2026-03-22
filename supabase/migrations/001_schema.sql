-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Teams table (create first, before profiles)
CREATE TABLE teams (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(64) UNIQUE NOT NULL,
  token       VARCHAR(32) UNIQUE NOT NULL
                DEFAULT substr(md5(random()::text), 1, 12),
  score       INTEGER NOT NULL DEFAULT 0,
  country     VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Profiles table (extends auth.users)
CREATE TABLE profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username     VARCHAR(48) UNIQUE NOT NULL,
  role         VARCHAR(16) NOT NULL DEFAULT 'player'
                 CHECK (role IN ('player', 'admin')),
  team_id      UUID REFERENCES teams(id) ON DELETE SET NULL,
  score        INTEGER NOT NULL DEFAULT 0,
  avatar_seed  VARCHAR(32),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Categories table
CREATE TABLE categories (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(64) UNIQUE NOT NULL,
  icon        VARCHAR(32) DEFAULT '🔒',
  color       VARCHAR(16) DEFAULT '#22d3ee',
  sort_order  INTEGER DEFAULT 0
);

-- Insert default categories
INSERT INTO categories (name, icon, color, sort_order) VALUES
  ('Web', '🌐', '#38bdf8', 1),
  ('Crypto', '🔐', '#a78bfa', 2),
  ('Forensics', '🔍', '#34d399', 3),
  ('Pwn', '💣', '#f87171', 4),
  ('Reverse', '⚙️', '#fb923c', 5),
  ('OSINT', '🕵️', '#facc15', 6),
  ('Misc', '🎲', '#94a3b8', 7);

-- Challenges table
CREATE TABLE challenges (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id   UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title         VARCHAR(128) NOT NULL,
  description   TEXT NOT NULL,
  points        INTEGER NOT NULL DEFAULT 100,
  flag          TEXT NOT NULL,
  difficulty    VARCHAR(16) NOT NULL DEFAULT 'medium'
                  CHECK (difficulty IN ('easy','medium','hard','insane')),
  author        VARCHAR(64),
  files         TEXT[],
  links         TEXT[],
  max_attempts  INTEGER DEFAULT NULL,
  is_visible    BOOLEAN NOT NULL DEFAULT false,
  solve_count   INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hints table
CREATE TABLE hints (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  challenge_id  UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  content       TEXT NOT NULL,
  cost          INTEGER NOT NULL DEFAULT 0,
  sort_order    INTEGER DEFAULT 0
);

-- Hint unlocks table
CREATE TABLE hint_unlocks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  hint_id      UUID NOT NULL REFERENCES hints(id) ON DELETE CASCADE,
  unlocked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, hint_id)
);

-- Submissions table
CREATE TABLE submissions (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  challenge_id  UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  team_id       UUID REFERENCES teams(id) ON DELETE SET NULL,
  flag_attempt  TEXT NOT NULL,
  is_correct    BOOLEAN NOT NULL,
  points_earned INTEGER NOT NULL DEFAULT 0,
  submitted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX submissions_unique_solve
  ON submissions(user_id, challenge_id)
  WHERE is_correct = true;

-- Announcements table
CREATE TABLE announcements (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title       VARCHAR(255) NOT NULL,
  body        TEXT NOT NULL,
  author_id   UUID NOT NULL REFERENCES profiles(id),
  is_pinned   BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- CTF settings table
CREATE TABLE ctf_settings (
  key    VARCHAR(64) PRIMARY KEY,
  value  TEXT NOT NULL
);

INSERT INTO ctf_settings (key, value) VALUES
  ('ctf_name', 'Chakravyuha'),
  ('ctf_start', '2025-01-01T00:00:00Z'),
  ('ctf_end', '2025-01-07T23:59:59Z'),
  ('registration_open', 'true'),
  ('scoreboard_public', 'true');

-- ============================================
-- TRIGGERS & FUNCTIONS
-- ============================================

-- Helper function for RLS
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Trigger: Create profile on new user
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, avatar_seed)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE LOG 'Error in handle_new_user: %', SQLERRM;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_user ON auth.users;
CREATE TRIGGER trg_new_user
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Trigger: Award points on correct submission
CREATE OR REPLACE FUNCTION on_correct_submission()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.is_correct THEN
    UPDATE profiles
      SET score = score + NEW.points_earned
      WHERE id = NEW.user_id;

    IF NEW.team_id IS NOT NULL THEN
      UPDATE teams
        SET score = score + NEW.points_earned
        WHERE id = NEW.team_id;
    END IF;

    UPDATE challenges
      SET solve_count = solve_count + 1
      WHERE id = NEW.challenge_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_correct_submission
  AFTER INSERT ON submissions
  FOR EACH ROW EXECUTE FUNCTION on_correct_submission();

-- Trigger: Update challenge updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_challenge_updated
  BEFORE UPDATE ON challenges
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE hints ENABLE ROW LEVEL SECURITY;
ALTER TABLE hint_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE ctf_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY profiles_select_all ON profiles FOR SELECT USING (true);
CREATE POLICY profiles_insert_own ON profiles FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY profiles_update_own ON profiles FOR UPDATE USING (id = auth.uid() OR is_admin());

-- Teams policies
CREATE POLICY teams_select_all ON teams FOR SELECT USING (true);
CREATE POLICY teams_insert_auth ON teams FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY teams_update_admin ON teams FOR UPDATE USING (is_admin());
CREATE POLICY teams_delete_admin ON teams FOR DELETE USING (is_admin());

-- Challenges policies
CREATE POLICY challenges_player_select ON challenges FOR SELECT 
  USING (is_visible = true OR is_admin());
CREATE POLICY challenges_admin_write ON challenges FOR ALL USING (is_admin());

-- Hints policies
CREATE POLICY hints_player_select ON hints FOR SELECT 
  USING (
    EXISTS (
      SELECT 1 FROM challenges c 
      WHERE c.id = hints.challenge_id 
      AND (c.is_visible = true OR is_admin())
    )
  );
CREATE POLICY hints_admin_write ON hints FOR ALL USING (is_admin());

-- Hint unlocks policies
CREATE POLICY hint_unlocks_own ON hint_unlocks FOR SELECT USING (user_id = auth.uid());
CREATE POLICY hint_unlocks_insert ON hint_unlocks FOR INSERT WITH CHECK (user_id = auth.uid());

-- Submissions policies
CREATE POLICY submissions_own_select ON submissions FOR SELECT 
  USING (user_id = auth.uid() OR is_admin());
CREATE POLICY submissions_insert_own ON submissions FOR INSERT WITH CHECK (user_id = auth.uid());

-- Announcements policies
CREATE POLICY announcements_select_all ON announcements FOR SELECT USING (true);
CREATE POLICY announcements_admin_write ON announcements FOR ALL USING (is_admin());

-- CTF settings policies
CREATE POLICY ctf_settings_select_all ON ctf_settings FOR SELECT USING (true);
CREATE POLICY ctf_settings_admin_write ON ctf_settings FOR ALL USING (is_admin());

-- Categories policies
CREATE POLICY categories_select_all ON categories FOR SELECT USING (true);
CREATE POLICY categories_admin_write ON categories FOR ALL USING (is_admin());

-- ============================================
-- VIEWS
-- ============================================

CREATE VIEW v_user_leaderboard AS
SELECT
  p.id,
  p.username,
  p.avatar_seed,
  t.name AS team_name,
  p.score,
  COUNT(s.id) FILTER (WHERE s.is_correct) AS solves,
  MAX(s.submitted_at) FILTER (WHERE s.is_correct) AS last_solve
FROM profiles p
LEFT JOIN teams t ON t.id = p.team_id
LEFT JOIN submissions s ON s.user_id = p.id
WHERE p.role = 'player'
GROUP BY p.id, t.name
ORDER BY p.score DESC, last_solve ASC NULLS LAST;

CREATE VIEW v_team_leaderboard AS
SELECT
  t.id,
  t.name,
  t.country,
  t.score,
  COUNT(DISTINCT p.id) AS member_count,
  COUNT(DISTINCT s.challenge_id) FILTER (WHERE s.is_correct) AS solves,
  MAX(s.submitted_at) FILTER (WHERE s.is_correct) AS last_solve
FROM teams t
LEFT JOIN profiles p ON p.team_id = t.id
LEFT JOIN submissions s ON s.team_id = t.id
GROUP BY t.id
ORDER BY t.score DESC, last_solve ASC NULLS LAST;
