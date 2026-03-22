# CTF Platform — Full Technical Documentation
### Supabase + Vercel Edition

> A completely serverless, Jeopardy-style Capture The Flag platform.  
> **Auth + Database** → Supabase &nbsp;|&nbsp; **Hosting + Serverless API** → Vercel  
> Zero servers to manage. Deploys in under 10 minutes. Runs free for most CTF events.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [System Architecture](#2-system-architecture)
3. [Repository Structure](#3-repository-structure)
4. [Supabase Setup](#4-supabase-setup)
5. [Database Schema (Deep Dive)](#5-database-schema-deep-dive)
6. [Row Level Security (RLS)](#6-row-level-security-rls)
7. [Database Triggers & Functions](#7-database-triggers--functions)
8. [Database Views](#8-database-views)
9. [Vercel Serverless API](#9-vercel-serverless-api)
10. [API Reference — All Endpoints](#10-api-reference--all-endpoints)
11. [Frontend Application](#11-frontend-application)
12. [Authentication Flow](#12-authentication-flow)
13. [Feature Walkthroughs](#13-feature-walkthroughs)
14. [Configuration Reference](#14-configuration-reference)
15. [Local Development Setup](#15-local-development-setup)
16. [Deploying to Vercel](#16-deploying-to-vercel)
17. [Admin Guide](#17-admin-guide)
18. [Security Hardening](#18-security-hardening)
19. [Cost & Scaling](#19-cost--scaling)
20. [Troubleshooting](#20-troubleshooting)

---

## 1. Project Overview

The CTF Platform is a self-hosted, fully serverless web application for running **Jeopardy-style Capture The Flag competitions**. Players register accounts, optionally form teams, solve hacking challenges across multiple categories, and compete on a live scoreboard.

### What It Does

| Feature | Description |
|---|---|
| **Jeopardy challenges** | Challenges grouped by category (Web, Crypto, Pwn, etc.) with difficulty ratings |
| **Flag submission** | Players submit text flags; the server checks them with rate limiting |
| **Hint system** | Each challenge can have hints; players pay points to unlock them |
| **Teams** | Players create or join teams; scores aggregate at the team level |
| **Leaderboard** | Individual and team scoreboards sorted by score + last-solve tiebreaker |
| **Admin panel** | Full challenge CRUD, user listing, live stats, CTF settings |
| **Announcements** | Admins post pinned or regular announcements visible to all players |

### Why Supabase + Vercel?

| Concern | Solution |
|---|---|
| **Authentication** | Supabase Auth handles login, registration, session tokens, and JWT signing — no auth code to write |
| **Database** | Supabase provides managed PostgreSQL with built-in Row Level Security, triggers, and an auto-generated REST API |
| **Backend API** | Vercel Serverless Functions replace a traditional Express server — no server to manage or pay for |
| **Frontend** | Vercel hosts the React build as a static site, served from a global CDN |
| **Zero cold infrastructure** | There is no `server.js` process to keep alive; every function wakes on demand |

---

## 2. System Architecture

### High-Level Diagram

```
┌──────────────────────────────────────────────────────────────┐
│                       User's Browser                         │
│                                                              │
│  React SPA (Vite build served from Vercel CDN)               │
│                                                              │
│  ┌──────────────────┐    ┌─────────────────────────────────┐ │
│  │  Supabase Auth   │    │  Vercel Serverless Functions    │ │
│  │  (direct call)   │    │  /api/challenges                │ │
│  │                  │    │  /api/submit                    │ │
│  │  signUp()        │    │  /api/hints                     │ │
│  │  signInWith      │    │  /api/scoreboard                │ │
│  │  Password()      │    │  /api/admin                     │ │
│  │                  │    │  /api/profile                   │ │
│  │  Returns JWT ────┼────┼──► All functions verify JWT     │ │
│  └──────────────────┘    └────────────┬────────────────────┘ │
└───────────────────────────────────────┼──────────────────────┘
                                        │ service_role key
                                        │ (bypasses RLS)
                            ┌───────────▼──────────────────────┐
                            │         Supabase                 │
                            │                                  │
                            │  ┌──────────────────────────┐   │
                            │  │   Auth (auth.users)       │   │
                            │  │   Email/password auth     │   │
                            │  │   JWT generation          │   │
                            │  └────────────┬─────────────┘   │
                            │               │ trigger          │
                            │  ┌────────────▼─────────────┐   │
                            │  │   PostgreSQL Database     │   │
                            │  │                          │   │
                            │  │   profiles               │   │
                            │  │   teams                  │   │
                            │  │   challenges             │   │
                            │  │   categories             │   │
                            │  │   hints                  │   │
                            │  │   hint_unlocks           │   │
                            │  │   submissions            │   │
                            │  │   announcements          │   │
                            │  │   ctf_settings           │   │
                            │  │                          │   │
                            │  │   RLS Policies           │   │
                            │  │   Triggers               │   │
                            │  │   Views                  │   │
                            │  └──────────────────────────┘   │
                            └──────────────────────────────────┘
```

### Request Flow — A Player Submitting a Flag

```
1.  Player types flag into the UI and clicks Submit
2.  React calls fetch('/api/submit', { body: { challenge_id, flag } })
    with Authorization: Bearer <supabase_access_token> header
3.  Vercel routes the request to api/submit.js (serverless function)
4.  submit.js calls supabase.auth.getUser(token) to verify the JWT
    and get the authenticated user's ID
5.  submit.js checks rate limit (5 submissions / 30 s per user/challenge)
6.  submit.js queries Supabase for the challenge (is_visible=true)
7.  submit.js queries Supabase to check if already solved
8.  submit.js queries Supabase for total attempt count (if max_attempts set)
9.  submit.js reads the user's team_id from profiles
10. submit.js inserts a row into submissions
11. PostgreSQL trigger on_correct_submission() fires automatically:
    - If correct: updates profiles.score, teams.score, challenges.solve_count
12. submit.js returns { correct: true/false, points: N } to the browser
13. React updates the UI — card shows ✓, score in nav updates
```

### Two Authentication Modes

The platform uses two different Supabase credential levels:

| Mode | Key Used | Where | Purpose |
|---|---|---|---|
| **Browser (anon)** | `VITE_SUPABASE_ANON_KEY` | Frontend `.env.local` | Supabase Auth calls directly from the browser (login, register, session refresh) |
| **Server (service)** | `SUPABASE_SERVICE_KEY` | Vercel environment variables | Serverless functions bypass Row Level Security to perform server-side logic securely |

> ⚠️ **Critical:** The `SUPABASE_SERVICE_KEY` (service_role) bypasses all RLS policies. It must never be exposed in frontend code. It lives only in Vercel's encrypted environment variables.

---

## 3. Repository Structure

```
ctf-platform/
│
├── vercel.json                    # Vercel build config, routing, env refs
├── package.json                   # Root package (supabase-js, vercel CLI)
│
├── api/                           # Vercel Serverless Functions (Node.js 20)
│   ├── challenges.js              # GET  /api/challenges
│   ├── submit.js                  # POST /api/submit
│   ├── hints.js                   # GET  /api/hints   — list hints
│   │                              # POST /api/hints   — unlock a hint
│   ├── scoreboard.js              # GET  /api/scoreboard?type=users|teams
│   ├── admin.js                   # GET|POST|PATCH|DELETE /api/admin?resource=...
│   └── profile.js                 # GET  /api/profile
│                                  # POST /api/profile  — join/create team
│
├── supabase/
│   └── migrations/
│       ├── 001_schema.sql         # Tables, indexes, RLS, triggers, views
│       └── 002_functions.sql      # RPC helpers (deduct_hint_points, make_admin)
│
└── frontend/
    ├── package.json               # React 18, @supabase/supabase-js, Vite
    ├── vite.config.js             # Dev server + proxy /api → localhost:3000
    ├── index.html                 # HTML entry point
    └── src/
        ├── main.jsx               # ReactDOM.createRoot entry
        └── App.jsx                # Entire React SPA (single file)
```

### Why a Single `App.jsx`?

The entire frontend lives in one file for portability. No component folder to navigate, no import graphs to trace. Every piece of the UI — auth page, challenge board, scoreboard, admin panel, shared components, CSS, and context — is in one place. For a CTF platform this size, this is practical rather than limiting.

---

## 4. Supabase Setup

### Step 1 — Create a Project

1. Go to [supabase.com](https://supabase.com) and sign in
2. Click **New Project**
3. Choose an organization, set a project name (e.g., `ctf-platform`), set a strong database password, and pick the region closest to your players
4. Wait ~2 minutes for provisioning

### Step 2 — Collect Your Credentials

Go to **Project Settings → API** and note:

| Credential | Where to use it |
|---|---|
| **Project URL** (`https://xxxx.supabase.co`) | Frontend `.env.local` as `VITE_SUPABASE_URL` AND Vercel env as `SUPABASE_URL` |
| **anon / public key** | Frontend `.env.local` as `VITE_SUPABASE_ANON_KEY` |
| **service_role / secret key** | Vercel env as `SUPABASE_SERVICE_KEY` — never put in frontend |

### Step 3 — Run the Migrations

In the Supabase Dashboard, go to **SQL Editor** and run each migration in order:

**Run first:**
```
supabase/migrations/001_schema.sql
```
This creates all tables, indexes, Row Level Security policies, triggers, and views.

**Run second:**
```
supabase/migrations/002_functions.sql
```
This creates the `deduct_hint_points` RPC function and the `make_admin` helper.

After running both, verify in **Table Editor** that you see these tables:
`profiles`, `teams`, `challenges`, `categories`, `hints`, `hint_unlocks`, `submissions`, `announcements`, `ctf_settings`

### Step 4 — Configure Supabase Auth

In **Authentication → Settings**:

| Setting | Recommended value |
|---|---|
| **Email confirmations** | Disable for CTFs (players need to log in immediately) |
| **Minimum password length** | 8 |
| **Site URL** | Your Vercel production URL (e.g., `https://ctf.yourdomain.com`) |
| **Redirect URLs** | Same as Site URL |

---

## 5. Database Schema (Deep Dive)

### Table: `profiles`

This is the application's user table. It extends Supabase's internal `auth.users` table via a foreign key. When Supabase Auth creates a new user in `auth.users`, a trigger (`trg_new_user`) automatically inserts a corresponding row here.

```sql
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
```

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | Mirrors `auth.users.id` — same value, not a separate identifier |
| `username` | VARCHAR(48) | Unique display name. Set from `raw_user_meta_data.username` at signup |
| `role` | VARCHAR(16) | `'player'` (default) or `'admin'`. Use `make_admin()` to promote |
| `team_id` | UUID FK | Points to `teams.id`. NULL if the player is competing solo |
| `score` | INTEGER | Running total of points earned. Updated by `on_correct_submission` trigger |
| `avatar_seed` | VARCHAR(32) | Seed string for deterministic avatar generation (e.g., DiceBear) |
| `created_at` | TIMESTAMPTZ | Profile creation timestamp |

**Important relationship:** `ON DELETE CASCADE` on the FK to `auth.users` means deleting a user from Supabase Auth will cascade and delete their profile, submissions, hint unlocks, and all related data. This is intentional — a deleted user leaves no orphaned data.

---

### Table: `teams`

```sql
CREATE TABLE teams (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(64) UNIQUE NOT NULL,
  token       VARCHAR(32) UNIQUE NOT NULL
                DEFAULT substr(md5(random()::text), 1, 12),
  score       INTEGER NOT NULL DEFAULT 0,
  country     VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | Auto-generated team identifier |
| `name` | VARCHAR(64) | Unique team display name |
| `token` | VARCHAR(32) | Auto-generated 12-character invite token. Share with teammates |
| `score` | INTEGER | Cumulative team score. Updated by `on_correct_submission` trigger |
| `country` | VARCHAR(64) | Optional. Used for display on the team leaderboard |
| `created_at` | TIMESTAMPTZ | Team creation time |

The `token` column uses `substr(md5(random()::text), 1, 12)` for a compact, URL-safe invite code. It is set once at insertion and never changes.

---

### Table: `categories`

```sql
CREATE TABLE categories (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(64) UNIQUE NOT NULL,
  icon        VARCHAR(32) DEFAULT '🔒',
  color       VARCHAR(16) DEFAULT '#22d3ee',
  sort_order  INTEGER DEFAULT 0
);
```

Pre-seeded with 7 standard CTF categories:

| # | Name | Icon | Color |
|---|---|---|---|
| 1 | Web | 🌐 | `#38bdf8` |
| 2 | Crypto | 🔐 | `#a78bfa` |
| 3 | Forensics | 🔍 | `#34d399` |
| 4 | Pwn | 💣 | `#f87171` |
| 5 | Reverse | ⚙️ | `#fb923c` |
| 6 | OSINT | 🕵️ | `#facc15` |
| 7 | Misc | 🎲 | `#94a3b8` |

`sort_order` controls the display order of categories on the challenge board. Lower number = appears first.

---

### Table: `challenges`

The core challenge table. Flags are stored in plaintext by default — see [Security Hardening](#18-security-hardening) for how to hash them.

```sql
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
```

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | Auto-generated |
| `category_id` | UUID FK | `ON DELETE RESTRICT` — you cannot delete a category that has challenges |
| `title` | VARCHAR(128) | Displayed on the challenge card |
| `description` | TEXT | Full challenge description. Supports plain text; can be extended for Markdown |
| `points` | INTEGER | Point value awarded on first solve |
| `flag` | TEXT | The correct flag string. Store hashed in production |
| `difficulty` | VARCHAR | `easy`, `medium`, `hard`, or `insane` — enforced by CHECK constraint |
| `author` | VARCHAR(64) | Optional author name shown in the challenge modal |
| `files` | TEXT[] | Array of file download URLs (e.g., S3 links, Supabase Storage URLs) |
| `links` | TEXT[] | Array of challenge URLs (e.g., `http://challenge.ctf.example.com:8080`) |
| `max_attempts` | INTEGER | NULL = unlimited. If set, players get exactly this many total attempts |
| `is_visible` | BOOLEAN | Default `false`. Challenges are hidden until explicitly published |
| `solve_count` | INTEGER | Incremented atomically by a PostgreSQL trigger on every correct submission |
| `updated_at` | TIMESTAMPTZ | Auto-updated by `trg_challenge_updated` trigger on every UPDATE |

---

### Table: `hints`

Each challenge can have zero or more hints. Hints are revealed in order of `sort_order`.

```sql
CREATE TABLE hints (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  challenge_id  UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  content       TEXT NOT NULL,
  cost          INTEGER NOT NULL DEFAULT 0,
  sort_order    INTEGER DEFAULT 0
);
```

| Column | Notes |
|---|---|
| `challenge_id` | `ON DELETE CASCADE` — deleting a challenge deletes all its hints |
| `content` | The hint text. Never sent to the frontend unless the user has paid to unlock it |
| `cost` | Point deduction when the hint is unlocked. `0` = free hint |
| `sort_order` | Controls hint ordering. Hint 1 should be the gentlest nudge, Hint N the strongest |

---

### Table: `hint_unlocks`

Records which user has unlocked which hint. This is used by the hints API to decide whether to include `content` in the response.

```sql
CREATE TABLE hint_unlocks (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  hint_id      UUID NOT NULL REFERENCES hints(id) ON DELETE CASCADE,
  unlocked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, hint_id)
);
```

The `UNIQUE(user_id, hint_id)` constraint ensures a user cannot unlock the same hint twice (and be charged twice). The hints API checks for an existing row before inserting and returns the content immediately if already unlocked — making the unlock operation idempotent.

---

### Table: `submissions`

Every flag attempt — correct or incorrect — is recorded here. This is your audit log.

```sql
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
```

| Column | Notes |
|---|---|
| `team_id` | Snapshot of the user's team at submission time. If a user later changes teams, historical submissions still reference the original team |
| `flag_attempt` | The raw flag string typed by the player — useful for forensic analysis |
| `is_correct` | `true` for a solve, `false` for a wrong guess |
| `points_earned` | `challenge.points` if correct, `0` if wrong |

**Partial unique index:** `submissions_unique_solve` prevents a user from solving the same challenge twice. The `WHERE is_correct = true` clause means wrong guesses are not constrained — only one correct submission per `(user_id, challenge_id)` pair is allowed.

---

### Table: `announcements`

```sql
CREATE TABLE announcements (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title       VARCHAR(255) NOT NULL,
  body        TEXT NOT NULL,
  author_id   UUID NOT NULL REFERENCES profiles(id),
  is_pinned   BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Pinned announcements sort before unpinned ones. The 20 most recent announcements are returned by the API, pinned first.

---

### Table: `ctf_settings`

A flexible key-value store for competition-wide configuration. All values are stored as `TEXT` — the application is responsible for type coercion.

```sql
CREATE TABLE ctf_settings (
  key    VARCHAR(64) PRIMARY KEY,
  value  TEXT NOT NULL
);
```

**Default rows inserted by migration:**

| key | Default value | Description |
|---|---|---|
| `ctf_name` | `HackQuest CTF` | Competition name shown in UI |
| `ctf_start` | `2025-01-01T00:00:00Z` | Start datetime (ISO 8601 UTC) |
| `ctf_end` | `2025-01-07T23:59:59Z` | End datetime (ISO 8601 UTC) |
| `registration_open` | `true` | `"true"` or `"false"` — controls whether new users can register |
| `scoreboard_public` | `true` | `"true"` or `"false"` — controls scoreboard visibility |

Update any setting via the admin API (`PATCH /api/admin?resource=settings`) or directly in SQL:

```sql
UPDATE ctf_settings SET value = 'My Awesome CTF 2025' WHERE key = 'ctf_name';
```

---

## 6. Row Level Security (RLS)

Supabase enforces Row Level Security on every table. RLS policies decide what each authenticated user (identified by `auth.uid()`) can see and do. The serverless functions use the `service_role` key which **bypasses RLS**, giving them unrestricted access to perform server-side logic. Direct client-to-Supabase queries (if any) are restricted by RLS.

### The `is_admin()` Helper Function

```sql
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;
```

This function is called by multiple RLS policies. `SECURITY DEFINER` means it runs with the privileges of its creator (not the calling user), so it can query `profiles` even when the calling context has restricted access.

### Policy Reference by Table

#### `profiles`

| Policy | Operation | Rule |
|---|---|---|
| `profiles_select_all` | SELECT | `USING (true)` — anyone can read all profiles |
| `profiles_insert_own` | INSERT | `WITH CHECK (id = auth.uid())` — you can only create your own profile |
| `profiles_update_own` | UPDATE | `USING (id = auth.uid() OR is_admin())` — edit your own, or any if admin |

#### `teams`

| Policy | Operation | Rule |
|---|---|---|
| `teams_select_all` | SELECT | `USING (true)` — public read |
| `teams_insert_auth` | INSERT | `WITH CHECK (auth.uid() IS NOT NULL)` — any logged-in user can create a team |
| `teams_update_admin` | UPDATE | `USING (is_admin())` — admin only |
| `teams_delete_admin` | DELETE | `USING (is_admin())` — admin only |

#### `challenges`

| Policy | Operation | Rule |
|---|---|---|
| `challenges_player_select` | SELECT | `USING (is_visible = true OR is_admin())` — players see visible only; admins see all |
| `challenges_admin_write` | ALL | `USING (is_admin())` — admin-only write access |

This RLS policy means a player cannot discover hidden challenges even if they query Supabase's PostgREST API directly with their own JWT.

#### `hints`

| Policy | Operation | Rule |
|---|---|---|
| `hints_player_select` | SELECT | Hints are readable only if the parent challenge is visible, or if admin |
| `hints_admin_write` | ALL | `USING (is_admin())` |

Note: The hint `content` is gated at the **application layer** (in `api/hints.js`), not at the RLS layer. RLS only controls whether the row is visible at all; the API strips content from locked hints.

#### `hint_unlocks`

| Policy | Operation | Rule |
|---|---|---|
| `hint_unlocks_own` | SELECT | `USING (user_id = auth.uid())` — see your own unlocks |
| `hint_unlocks_insert` | INSERT | `WITH CHECK (user_id = auth.uid())` — only unlock for yourself |

#### `submissions`

| Policy | Operation | Rule |
|---|---|---|
| `submissions_own_select` | SELECT | `USING (user_id = auth.uid() OR is_admin())` |
| `submissions_insert_own` | INSERT | `WITH CHECK (user_id = auth.uid())` — you can only submit as yourself |

#### `announcements`, `ctf_settings`, `categories`

All three follow the same pattern: `SELECT` is public (`USING (true)`), write operations are admin-only.

---

## 7. Database Triggers & Functions

### Trigger: `trg_new_user` → `handle_new_user()`

**When:** `AFTER INSERT ON auth.users FOR EACH ROW`

**What it does:** Automatically creates a `profiles` row whenever Supabase Auth registers a new user. This decouples auth (managed by Supabase) from application data (managed by you).

```sql
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, username, avatar_seed)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1))
  );
  RETURN NEW;
END;
$$;
```

`raw_user_meta_data` is the JSON object passed in the `options.data` field of `supabase.auth.signUp()`. The frontend passes `{ username: "hacker42" }` — so `raw_user_meta_data->>'username'` extracts `"hacker42"`. If no username is provided, it falls back to the part of the email before the `@`.

---

### Trigger: `trg_correct_submission` → `on_correct_submission()`

**When:** `AFTER INSERT ON submissions FOR EACH ROW`

**What it does:** Atomically awards points when a correct submission is recorded. Because this is a PostgreSQL trigger, scoring is guaranteed to be consistent even under concurrent submissions.

```sql
CREATE OR REPLACE FUNCTION on_correct_submission()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NEW.is_correct THEN
    -- Award points to the individual player
    UPDATE profiles
      SET score = score + NEW.points_earned
      WHERE id = NEW.user_id;

    -- Award points to their team (if they have one)
    IF NEW.team_id IS NOT NULL THEN
      UPDATE teams
        SET score = score + NEW.points_earned
        WHERE id = NEW.team_id;
    END IF;

    -- Increment the challenge's solve counter
    UPDATE challenges
      SET solve_count = solve_count + 1
      WHERE id = NEW.challenge_id;
  END IF;
  RETURN NEW;
END;
$$;
```

The trigger only fires when `is_correct = true`, so wrong guesses do nothing beyond recording the attempt row.

---

### Trigger: `trg_challenge_updated` → `set_updated_at()`

**When:** `BEFORE UPDATE ON challenges FOR EACH ROW`

**What it does:** Sets `updated_at = NOW()` on every challenge update. This is standard practice to track when a challenge was last modified without requiring application code to manage the timestamp.

---

### RPC Function: `deduct_hint_points(p_user_id, p_cost)`

```sql
CREATE OR REPLACE FUNCTION deduct_hint_points(p_user_id UUID, p_cost INTEGER)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE profiles
  SET score = GREATEST(score - p_cost, 0)
  WHERE id = p_user_id;
END;
$$;
```

Called from `api/hints.js` when a player unlocks a hint. Uses `GREATEST(score - cost, 0)` to ensure scores never go negative — a player with 50 points cannot afford a 100-point hint deduction and would just drop to 0. This function is exposed as a callable RPC via `supabase.rpc("deduct_hint_points", {...})`.

---

### Helper Function: `make_admin(p_email)`

```sql
CREATE OR REPLACE FUNCTION make_admin(p_email TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM auth.users WHERE email = p_email;
  IF v_user_id IS NULL THEN RETURN 'User not found'; END IF;
  UPDATE profiles SET role = 'admin' WHERE id = v_user_id;
  RETURN 'Done — user is now admin: ' || p_email;
END;
$$;
```

Used from the Supabase SQL Editor to promote a registered user to admin. Only callable with the `service_role` key.

```sql
-- Usage:
SELECT make_admin('your@email.com');
```

---

## 8. Database Views

### View: `v_user_leaderboard`

Pre-aggregated individual leaderboard. Queries this view are orders of magnitude faster than computing aggregates on every scoreboard request.

```sql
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
```

**Tiebreaker logic:** When two players have equal scores, the player who achieved that score *earlier* (`last_solve ASC`) ranks higher. This incentivises speed when points are equal. `NULLS LAST` ensures players with no solves appear at the bottom.

---

### View: `v_team_leaderboard`

```sql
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
```

Note: `solves` here counts **distinct challenge IDs** — so if three team members all solve the same challenge, it counts as one team solve, not three.

---

## 9. Vercel Serverless API

### How Vercel Serverless Functions Work

Every `.js` file in the `api/` directory becomes a serverless function. Vercel automatically:
- Deploys each file as an independent function endpoint
- Scales it from 0 to N concurrent instances on demand
- Tears it down after inactivity (cold start ~300ms for Node.js)
- Provides Node.js 20.x runtime with npm modules from `package.json`

Functions export a default `handler(req, res)` function with the same interface as Express route handlers.

### `vercel.json` Configuration

```json
{
  "version": 2,
  "buildCommand": "cd frontend && npm install && npm run build",
  "outputDirectory": "frontend/dist",
  "installCommand": "npm install",
  "framework": null,
  "functions": {
    "api/*.js": {
      "runtime": "nodejs20.x",
      "maxDuration": 10
    }
  },
  "rewrites": [
    { "source": "/api/challenges", "destination": "/api/challenges" },
    { "source": "/api/submit",     "destination": "/api/submit" },
    { "source": "/api/hints",      "destination": "/api/hints" },
    { "source": "/api/scoreboard", "destination": "/api/scoreboard" },
    { "source": "/api/admin",      "destination": "/api/admin" },
    { "source": "/api/profile",    "destination": "/api/profile" },
    { "source": "/(.*)",           "destination": "/index.html" }
  ]
}
```

Key points:
- `buildCommand` runs `cd frontend && npm install && npm run build` — Vite builds the React SPA into `frontend/dist/`
- `outputDirectory: "frontend/dist"` tells Vercel to serve static files from there
- `framework: null` disables auto-detection (the project is not a Next.js app)
- `maxDuration: 10` — each serverless function has a 10-second timeout
- The final rewrite `"/(.*)" → "/index.html"` is the SPA catch-all — any URL that doesn't match an API route or static file serves the React index, enabling client-side routing

### Shared Pattern Across All API Functions

Every API function follows the same authentication pattern:

```javascript
import { createClient } from "@supabase/supabase-js";

// Service-role client — bypasses RLS, only safe server-side
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

export default async function handler(req, res) {
  // 1. Extract JWT from Authorization header
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Unauthorized" });

  // 2. Verify token with Supabase Auth — gets the user object
  const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
  if (authErr || !user) return res.status(401).json({ error: "Invalid token" });

  // 3. Business logic using user.id ...
}
```

`supabase.auth.getUser(token)` validates the JWT signature and expiry against Supabase's Auth service, returning the authenticated user's ID if valid.

### Rate Limiting in `api/submit.js`

```javascript
const rateLimits = new Map();

function checkRateLimit(key, max = 5, windowMs = 30_000) {
  const now = Date.now();
  const r = rateLimits.get(key) || { count: 0, start: now };
  if (now - r.start > windowMs) { r.count = 0; r.start = now; }
  r.count++;
  rateLimits.set(key, r);
  return r.count > max;
}
```

This in-memory rate limiter allows **5 submission attempts per 30 seconds per user per challenge**. It uses a sliding Map keyed by `submit:<userId>:<challengeId>`.

**Limitation:** Because Vercel can run multiple serverless instances simultaneously, this Map is per-instance — not global. Under high load, a single user could theoretically hit 5 × N (where N is the number of active instances). For production CTFs with 100+ concurrent users, replace this with [Upstash Redis](https://upstash.com) and the `@upstash/ratelimit` library.

### Admin Authorization in `api/admin.js`

```javascript
async function requireAdmin(token) {
  if (!token) return null;
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  return profile?.role === "admin" ? user : null;
}
```

This helper verifies the JWT and then checks the user's `role` in the `profiles` table. It returns the user object if admin, or `null` if not. All admin routes call this at the start and return `403 Forbidden` if it returns null.

---

## 10. API Reference — All Endpoints

All endpoints require `Authorization: Bearer <token>` unless noted. The token is the `access_token` from Supabase Auth.

---

### `GET /api/challenges`

Returns all visible challenges with the current user's solve status and attempt count merged in.

**Authentication:** Required (any authenticated user)

**Response `200`:**
```json
[
  {
    "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "title": "Basic XSS",
    "description": "Find the stored XSS vulnerability on the profile page.",
    "points": 150,
    "difficulty": "easy",
    "author": "admin",
    "files": ["https://storage.example.com/chall1.zip"],
    "links": ["http://chall.ctf.example.com:3001"],
    "solve_count": 42,
    "max_attempts": null,
    "category_id": "uuid...",
    "category": "Web",
    "icon": "🌐",
    "color": "#38bdf8",
    "solved": false,
    "attempt_count": 3
  }
]
```

**How it works:**
1. Fetches all challenges where `is_visible = true`, joined with category data
2. Fetches all correct submissions by the current user → builds a `Set` of solved challenge IDs
3. Fetches all incorrect submissions by the current user → builds a count `Map`
4. Merges solve status and attempt count onto each challenge object
5. Returns sorted by `points ASC` (easiest/lowest point value first within each category)

**Cache header:** `Cache-Control: no-store` — never cached, always fresh.

---

### `POST /api/submit`

Submits a flag attempt for a challenge.

**Authentication:** Required

**Request body:**
```json
{
  "challenge_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "flag": "CTF{xss_is_fun_42}"
}
```

**Response `200` — correct:**
```json
{ "correct": true, "points": 150 }
```

**Response `200` — wrong:**
```json
{ "correct": false, "points": 0 }
```

**Error responses:**

| Code | Body | Cause |
|---|---|---|
| `400` | `{ "error": "Missing fields" }` | `challenge_id` or `flag` not in body |
| `401` | `{ "error": "Unauthorized" }` | No token or invalid token |
| `403` | `{ "error": "Max attempts reached" }` | `challenge.max_attempts` exhausted |
| `404` | `{ "error": "Challenge not found" }` | Challenge doesn't exist or is not visible |
| `409` | `{ "error": "Already solved!" }` | User has already submitted a correct flag |
| `429` | `{ "error": "Submitting too fast, slow down" }` | Rate limit: 5 attempts per 30 seconds |
| `500` | `{ "error": "<db message>" }` | Database error on insert |

**Validation sequence (in order):**
1. Parse `challenge_id` and `flag` from body
2. Rate limit check: `submit:<userId>:<challengeId>` → 5 per 30s
3. Fetch challenge — must exist and `is_visible = true`
4. Check for existing correct submission (prevents double-solve)
5. If `max_attempts` is set: count all submissions and reject if limit reached
6. Fetch user's current `team_id` from `profiles`
7. Compare `flag.trim()` === `challenge.flag`
8. Insert submission row — trigger fires automatically for scoring

---

### `GET /api/hints?challenge_id=<uuid>`

Lists all hints for a challenge. Locked hint content is replaced with `null`.

**Authentication:** Required

**Query params:**

| Param | Required | Description |
|---|---|---|
| `challenge_id` | ✓ | UUID of the challenge |

**Response `200`:**
```json
[
  {
    "id": "uuid...",
    "cost": 25,
    "sort_order": 0,
    "unlocked": false,
    "content": null
  },
  {
    "id": "uuid...",
    "cost": 0,
    "sort_order": 1,
    "unlocked": true,
    "content": "The vulnerability is in the search parameter."
  }
]
```

---

### `POST /api/hints`

Unlocks a hint for the current user, deducting its cost from their score.

**Authentication:** Required

**Request body:**
```json
{ "hint_id": "uuid..." }
```

**Response `200`:**
```json
{ "content": "The vulnerability is in the search parameter.", "cost": 25 }
```

**Response `200` (already unlocked — idempotent):**
```json
{ "content": "The vulnerability is in the search parameter.", "cost": 0 }
```

When already unlocked, `cost: 0` signals that no points were deducted this time.

**Error responses:**

| Code | Body | Cause |
|---|---|---|
| `400` | `{ "error": "hint_id required" }` | Missing body field |
| `404` | `{ "error": "Hint not found" }` | No hint with that ID |

---

### `GET /api/scoreboard?type=users`

Individual player leaderboard, top 100.

**Response `200`:**
```json
[
  {
    "id": "uuid...",
    "username": "hacker42",
    "avatar_seed": "hacker42",
    "team_name": "AlphaCrew",
    "score": 2750,
    "solves": "18",
    "last_solve": "2025-01-03T14:22:00Z"
  }
]
```

Returned in order: score descending, then last_solve ascending (tiebreaker).

---

### `GET /api/scoreboard?type=teams`

Team leaderboard, top 100.

**Response `200`:**
```json
[
  {
    "id": "uuid...",
    "name": "AlphaCrew",
    "country": "India",
    "score": 8200,
    "member_count": "3",
    "solves": "54",
    "last_solve": "2025-01-04T09:11:00Z"
  }
]
```

---

### `GET /api/profile`

Returns the current user's full profile with team name.

**Response `200`:**
```json
{
  "id": "uuid...",
  "username": "hacker42",
  "role": "player",
  "score": 2750,
  "avatar_seed": "hacker42",
  "team_id": "uuid...",
  "team_name": "AlphaCrew",
  "team_token": "abc123xyz456"
}
```

---

### `POST /api/profile`

Joins an existing team or creates a new one.

**Request body — create team:**
```json
{ "action": "create", "team_name": "AlphaCrew" }
```

**Request body — join team:**
```json
{ "action": "join", "team_token": "abc123xyz456" }
```

**Response `200`:**
```json
{ "team_id": "uuid..." }
```

**Error responses:**

| Code | Body | Cause |
|---|---|---|
| `400` | `{ "error": "<db message>" }` | Team name already taken |
| `400` | `{ "error": "Invalid action" }` | action is not `create` or `join` |
| `404` | `{ "error": "Team token not found" }` | No team with that invite token |

---

### Admin Endpoints — `GET /api/admin?resource=stats`

Returns platform-wide counts. Admin only.

**Response `200`:**
```json
{
  "users": 127,
  "teams": 31,
  "solves": 843,
  "challenges": 32
}
```

---

### `GET /api/admin?resource=challenges`

Returns all challenges (visible and hidden) with category info. Admin only.

---

### `POST /api/admin?resource=challenges`

Creates a new challenge. Admin only.

**Request body:**
```json
{
  "category_id": "uuid...",
  "title": "SQL Injection 101",
  "description": "There's a login form. Something seems off...",
  "points": 100,
  "flag": "CTF{sql_1nj3ct10n_b4s1cs}",
  "difficulty": "easy",
  "author": "admin",
  "files": ["https://storage.supabase.co/..."],
  "links": ["http://chall.ctf.example.com:3001"],
  "max_attempts": null,
  "is_visible": false
}
```

**Response `201`:**
```json
{ "id": "uuid..." }
```

---

### `PATCH /api/admin?resource=challenges&id=<uuid>`

Updates specific fields of a challenge. Only the fields listed in the allowlist are accepted. Admin only.

**Allowed fields:** `title`, `description`, `points`, `flag`, `difficulty`, `author`, `files`, `links`, `is_visible`, `max_attempts`

**Example — publish a challenge:**
```json
{ "is_visible": true }
```

**Example — update points and flag:**
```json
{ "points": 200, "flag": "CTF{updated_flag}" }
```

**Response `200`:** `{ "success": true }`

---

### `DELETE /api/admin?resource=challenges&id=<uuid>`

Permanently deletes a challenge. Because of `ON DELETE CASCADE`, this also deletes all hints, hint unlocks, and submissions for that challenge. Admin only.

**Response `200`:** `{ "success": true }`

---

### `POST /api/admin?resource=hints`

Adds a hint to a challenge. Admin only.

**Request body:**
```json
{
  "challenge_id": "uuid...",
  "content": "Try using single quotes in the username field.",
  "cost": 25,
  "sort_order": 0
}
```

**Response `201`:** `{ "id": "uuid..." }`

---

### `GET /api/admin?resource=users`

Lists all player profiles. Admin only.

**Response `200`:**
```json
[
  {
    "id": "uuid...",
    "username": "hacker42",
    "role": "player",
    "score": 2750,
    "team_id": "uuid...",
    "created_at": "2025-01-01T10:00:00Z"
  }
]
```

---

### `GET /api/admin?resource=settings`

Returns all CTF settings as a flat object. Admin only.

**Response `200`:**
```json
{
  "ctf_name": "HackQuest CTF",
  "ctf_start": "2025-01-01T00:00:00Z",
  "ctf_end": "2025-01-07T23:59:59Z",
  "registration_open": "true",
  "scoreboard_public": "true"
}
```

---

### `PATCH /api/admin?resource=settings`

Updates one or more settings using upsert. Admin only.

**Request body:**
```json
{
  "ctf_name": "HackFest 2026",
  "registration_open": "false"
}
```

**Response `200`:** `{ "success": true }`

---

### `POST /api/admin?resource=announcements`

Posts an announcement. Admin only.

**Request body:**
```json
{
  "title": "CTF Starts in 30 Minutes!",
  "body": "All challenges will go live at 18:00 UTC. Good luck to all teams!",
  "is_pinned": true
}
```

**Response `201`:** `{ "id": "uuid..." }`

---

## 11. Frontend Application

The entire frontend is `frontend/src/App.jsx` — a single React 18 file using only hooks and context. It is built with Vite and served as a static SPA from Vercel's CDN.

### Dependencies

```json
{
  "@supabase/supabase-js": "^2.45.0",
  "react": "^18.3.1",
  "react-dom": "^18.3.1"
}
```

No routing library (React Router), no state manager (Redux/Zustand), no UI component library (MUI/Chakra). Client-side routing is handled by the Vercel catch-all rewrite (`/(.*) → /index.html`) and a simple `useState("challenges" | "scoreboard" | "admin")` page switcher.

### Vite Dev Proxy

```javascript
// vite.config.js
server: {
  port: 5173,
  proxy: {
    '/api': {
      target: 'http://localhost:3000',
      changeOrigin: true,
    }
  }
}
```

In development, `npm run dev` starts Vite on port 5173. All `/api/*` requests are proxied to `localhost:3000`, where `vercel dev` runs the serverless functions. This means you get the exact same URL structure locally as in production.

### Component Architecture

```
Root
└── AuthProvider                     (global auth context — wraps everything)
    └── App
        ├── [loading] → <Spinner />
        ├── [no session] → <AuthPage />
        └── [session exists]
            ├── <Nav />              sticky top nav + logout
            ├── page === "challenges"
            │   └── <ChallengesPage />
            │       ├── Filters (category select, difficulty select)
            │       ├── Challenge cards grid (grouped by category)
            │       └── <ChallengeModal /> (portal-style overlay, opens on card click)
            │           ├── Challenge metadata (title, points, difficulty, solves)
            │           ├── File download links
            │           ├── Hint list (locked/unlocked states)
            │           └── Flag submission form (or "SOLVED" banner)
            ├── page === "scoreboard"
            │   └── <ScoreboardPage />
            │       ├── Tab: Individual leaderboard
            │       └── Tab: Team leaderboard
            └── page === "admin" (role === "admin" only)
                └── <AdminPage />
                    ├── Tab: Overview (stat cards)
                    ├── Tab: Challenges (table + create form)
                    └── Tab: Users (table)
```

### `AuthProvider` and `AuthCtx`

```javascript
const AuthCtx = createContext(null);
const useAuth = () => useContext(AuthCtx);
```

`AuthProvider` manages the entire authentication lifecycle:

1. **On mount** — calls `supabase.auth.getSession()` to restore any existing session from localStorage
2. **Session listener** — `supabase.auth.onAuthStateChange()` fires on login, logout, and token refresh; updates context state
3. **Profile loading** — after a session is confirmed, `loadProfile(userId)` queries the `profiles` table for role, score, team info
4. **Logout** — calls `supabase.auth.signOut()` which clears localStorage and fires the state change listener

Values exposed via context:

| Value | Type | Description |
|---|---|---|
| `session` | Object \| null | Supabase session object including `access_token` |
| `profile` | Object \| null | Row from `profiles` joined with team name and token |
| `loading` | boolean | True while verifying session on initial load |
| `logout` | Function | Calls `supabase.auth.signOut()` |
| `loadProfile` | Function | Re-fetches profile (call after team changes) |

### `useApi()` Hook

```javascript
function useApi() {
  const { session } = useAuth();
  return useCallback(async (path, opts = {}) => {
    const r = await fetch(`/api${path}`, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token}`,
        ...opts.headers
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || "Request failed");
    return data;
  }, [session]);
}
```

Returns a memoized async function. Usage:

```javascript
const api = useApi();

// GET
const challenges = await api('/challenges');

// POST with body
const result = await api('/submit', {
  method: 'POST',
  body: { challenge_id: id, flag: 'CTF{...}' }
});

// Error is thrown automatically for non-2xx responses
```

### Design System

All CSS is injected as a string into a `<style>` tag. The design uses a **dark cyberpunk terminal aesthetic**:

| CSS Variable | Value | Usage |
|---|---|---|
| `--bg` | `#090c14` | Page background (near-black navy) |
| `--bg2` | `#0e1422` | Card backgrounds |
| `--bg3` | `#131929` | Input/nested panel backgrounds |
| `--border` | `#1e2d4a` | Default border colour |
| `--border2` | `#2a3f63` | Hover border colour |
| `--text` | `#c8d8f0` | Primary text (cool light blue) |
| `--muted` | `#5a7499` | Labels, secondary text |
| `--accent` | `#00d4ff` | Cyan accent — buttons, links, active state |
| `--green` | `#00ff88` | Correct flag, solved state, success |
| `--red` | `#ff4466` | Wrong flag, error, danger |
| `--amber` | `#ffaa00` | Medium difficulty, warnings, hint cost |
| `--purple` | `#a855f7` | Insane difficulty |
| `--font` | `'Rajdhani'` | UI font — wide, military feel |
| `--mono` | `'Share Tech Mono'` | Monospace font — scores, flags, labels |
| `--glow` | `box-shadow` | Cyan glow on focused/highlighted cards |

Both fonts are loaded from Google Fonts via `@import`. A `body::before` pseudo-element applies a CSS scanline effect using `repeating-linear-gradient`, giving the UI a subtle CRT monitor texture.

---

## 12. Authentication Flow

### Registration

```
User fills in: username, email, password, [teamMode]
                        │
                        ▼
supabase.auth.signUp({
  email,
  password,
  options: { data: { username } }      ← stored in raw_user_meta_data
})
                        │
                        ▼
Supabase creates row in auth.users
                        │
                        ▼
handle_new_user() trigger fires:
  INSERT INTO profiles (id, username, avatar_seed)
  VALUES (auth.users.id, raw_user_meta_data.username, ...)
                        │
                        ▼
If teamMode = "create":
  POST /api/profile { action: "create", team_name: "..." }
  → INSERT INTO teams, UPDATE profiles.team_id

If teamMode = "join":
  POST /api/profile { action: "join", team_token: "..." }
  → SELECT team by token, UPDATE profiles.team_id
                        │
                        ▼
supabase.auth.onAuthStateChange fires with new session
AuthProvider loads profile → UI shows challenge board
```

### Login

```
User submits: email, password
                        │
                        ▼
supabase.auth.signInWithPassword({ email, password })
                        │
                        ├── Failure → throws error → shown in UI
                        │
                        └── Success → returns { session, user }
                                        │
                                        ▼
                            session.access_token = JWT signed by Supabase
                                        │
                                        ▼
                            onAuthStateChange fires
                            → AuthProvider sets session
                            → loadProfile(user.id) fetches profile row
                            → UI renders Nav + ChallengesPage
```

### Token Lifecycle

Supabase issues short-lived **access tokens** (default 1 hour) and long-lived **refresh tokens** (default 1 week). The Supabase JS client automatically:
- Stores both tokens in `localStorage`
- Silently refreshes the access token before expiry
- Calls `onAuthStateChange` after every refresh

This means the `session.access_token` in `AuthCtx` is always valid — no manual refresh logic required in the application.

### How API Functions Verify Tokens

```javascript
const { data: { user }, error } = await supabase.auth.getUser(token);
```

`supabase.auth.getUser()` called with the service-role client makes a request to Supabase's Auth server to validate the JWT signature and expiry. It returns the full user object if valid. This is more secure than local JWT verification because it also catches tokens that were invalidated server-side (e.g., after a password change or explicit sign-out).

---

## 13. Feature Walkthroughs

### Challenge Board

1. `ChallengesPage` mounts and calls `api('/challenges')`
2. The response array is grouped into an object `{ "Web": [...], "Crypto": [...] }` using `Array.reduce()`
3. Category groups are rendered as sections; challenges within each group are rendered as cards sorted by ascending point value
4. **Category and difficulty filters** are `<select>` elements whose values are React state; filtering is entirely client-side since all challenges are loaded at once
5. **Solved challenges** show with a green card border, a green ✓ badge, and a green title in the modal
6. Clicking a card opens `<ChallengeModal>` which fetches hints for that challenge on mount

### Challenge Modal — Hint Unlock

```
User clicks "Hint 2" (cost: 50 pts, locked)
            │
window.confirm("Unlock this hint for 50 points?")
            │
            ├── Cancel → nothing happens
            │
            └── OK → api('/hints', { method: 'POST', body: { hint_id } })
                        │
                        ▼
                  api/hints.js POST handler:
                  1. Verify JWT
                  2. Fetch hint row
                  3. Check hint_unlocks — already unlocked? Return content, cost: 0
                  4. Call supabase.rpc('deduct_hint_points', { p_user_id, p_cost: 50 })
                     → UPDATE profiles SET score = GREATEST(score - 50, 0)
                  5. INSERT hint_unlocks row
                  6. Return { content: "...", cost: 50 }
                        │
                        ▼
                  React updates hints state:
                  hints.map(h => h.id === hint_id ? { ...h, unlocked: true, content } : h)
                  The locked hint box now shows the content text
```

### Flag Submission

```
User types "CTF{xss_stored_42}" → clicks Submit
            │
api('/submit', { method: 'POST', body: { challenge_id, flag: "CTF{xss_stored_42}" } })
            │
            ▼
Vercel api/submit.js:
  1. JWT verification
  2. Rate limit: submit:userId:challengeId → 5 / 30s
  3. Fetch challenge (is_visible = true)
  4. Check for existing correct submission
  5. Check max_attempts if set
  6. Fetch user's team_id from profiles
  7. "CTF{xss_stored_42}".trim() === challenge.flag ?
     ├── TRUE:  insert { is_correct: true,  points_earned: 150 }
     │          trigger fires → profiles.score += 150, teams.score += 150
     │          return { correct: true, points: 150 }
     └── FALSE: insert { is_correct: false, points_earned: 0 }
                return { correct: false, points: 0 }
            │
            ▼
React state update:
  result = { correct: true, points: 150 }
  → Show "✓ Correct! +150 points" green banner
  → onSolve(ch.id) called:
    setChallenges(cs => cs.map(c => c.id === ch.id ? { ...c, solved: true } : c))
  → Card gets green border + ✓ badge
```

### Admin — Creating a Challenge

1. Admin navigates to Admin → Challenges tab
2. Clicks **+ New Challenge** → create form slides open
3. Category dropdown is populated directly from Supabase (`supabase.from("categories").select("*")`)
4. Admin fills in title, description, category, difficulty, points, flag, author, visible toggle
5. Submits → `api('/admin?resource=challenges', { method: 'POST', body: form })`
6. `api/admin.js` POST handler calls `supabase.from("challenges").insert(req.body)`
7. Challenge is created with `is_visible = false` by default unless the toggle was on
8. Success message shown → challenge list re-fetches
9. Admin clicks the **HIDDEN** badge to toggle it to **VISIBLE** — `PATCH` request sent

---

## 14. Configuration Reference

### Frontend — `frontend/.env.local`

```dotenv
VITE_SUPABASE_URL=https://xxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Both values go in `frontend/.env.local` (never committed to git). Vite exposes them to the browser as `import.meta.env.VITE_SUPABASE_URL` and `import.meta.env.VITE_SUPABASE_ANON_KEY`.

### Serverless Functions — Vercel Environment Variables

Set these in **Vercel Dashboard → Project → Settings → Environment Variables**:

| Variable | Value | Environment |
|---|---|---|
| `SUPABASE_URL` | `https://xxxxxxxxxxx.supabase.co` | Production + Preview + Development |
| `SUPABASE_SERVICE_KEY` | `eyJ...` (service_role key) | Production + Preview + Development |

Also set the Vite vars as **Vercel** environment variables so the build step can access them:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Same as `SUPABASE_URL` |
| `VITE_SUPABASE_ANON_KEY` | Your anon key |

### Root `.env` for `vercel dev`

Create `.env` in the project root for local development with `vercel dev`:

```dotenv
SUPABASE_URL=https://xxxxxxxxxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...your-service-role-key...
```

---

## 15. Local Development Setup

### Prerequisites

| Tool | Version | Install |
|---|---|---|
| Node.js | 18+ | [nodejs.org](https://nodejs.org) |
| npm | 9+ | Bundled with Node |
| Vercel CLI | latest | `npm install -g vercel` |

### Step-by-Step

```bash
# 1. Clone the repo
git clone <repo-url>
cd ctf-platform

# 2. Install root dependencies (supabase-js, vercel)
npm install

# 3. Install frontend dependencies
cd frontend && npm install && cd ..

# 4. Set up Supabase (see Section 4)
#    Run 001_schema.sql and 002_functions.sql in Supabase SQL Editor

# 5. Configure environment variables
cp frontend/.env.example frontend/.env.local
# Edit frontend/.env.local with your Supabase URL and anon key

# Create root .env for vercel dev
cat > .env << EOF
SUPABASE_URL=https://your-ref.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
EOF

# 6. Start Vercel dev server (handles serverless functions on port 3000)
vercel dev
# → API available at http://localhost:3000/api/*

# 7. In a second terminal, start the Vite dev server
cd frontend && npm run dev
# → UI available at http://localhost:5173
# → /api/* requests are proxied to localhost:3000 by vite.config.js

# 8. Register an account, then promote yourself to admin:
# In Supabase SQL Editor:
SELECT make_admin('your@email.com');
```

### Verifying Everything Works

```bash
# Check the API is up
curl http://localhost:3000/api/challenges \
  -H "Authorization: Bearer <your-supabase-jwt>"

# Check the DB schema
# In Supabase Dashboard → Table Editor — you should see all 9 tables

# Check triggers exist
# In Supabase SQL Editor:
SELECT tgname, tgrelid::regclass FROM pg_trigger WHERE tgname LIKE 'trg_%';
```

---

## 16. Deploying to Vercel

### Option A — Vercel CLI (Fastest)

```bash
# From project root
vercel

# Follow prompts:
# - Link to existing project or create new
# - Confirm settings (build command, output dir from vercel.json)

# Add environment variables
vercel env add SUPABASE_URL
vercel env add SUPABASE_SERVICE_KEY
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY

# Deploy to production
vercel --prod
```

### Option B — GitHub Integration (Recommended for Teams)

1. Push your code to a GitHub repository
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository
3. Vercel auto-detects `vercel.json` and sets the build configuration
4. Add all four environment variables in the project settings
5. Every push to `main` auto-deploys; every PR gets a preview deployment

### Post-Deployment Checklist

After your first deployment:

- [ ] Visit `https://your-ctf.vercel.app` — you should see the login screen
- [ ] Register an account
- [ ] Run `SELECT make_admin('your@email.com')` in Supabase SQL Editor
- [ ] Log out and back in — Admin nav item should appear
- [ ] Create a test challenge in the Admin panel
- [ ] Toggle it to visible, then solve it from a player account
- [ ] Verify your score appears on the scoreboard

### Custom Domain

In Vercel Dashboard → Project → Settings → Domains:
1. Add your domain (e.g., `ctf.yourdomain.com`)
2. Follow Vercel's DNS instructions (add a CNAME record in your DNS provider)
3. Update **Supabase Auth → Settings → Site URL** to `https://ctf.yourdomain.com`

---

## 17. Admin Guide

### Before the CTF

**1. Set competition details:**
```
Admin Panel → (use the API or Supabase SQL Editor)
```
```sql
UPDATE ctf_settings SET value = 'My Awesome CTF 2026' WHERE key = 'ctf_name';
UPDATE ctf_settings SET value = '2026-06-01T00:00:00Z' WHERE key = 'ctf_start';
UPDATE ctf_settings SET value = '2026-06-07T23:59:59Z' WHERE key = 'ctf_end';
```

**2. Create challenges** in Admin → Challenges. Leave `is_visible = false`.

**3. Add hints** for each challenge using `POST /api/admin?resource=hints`.

**4. Test everything** with a player test account — register, solve a challenge, check the scoreboard.

**5. Open registration** (it's open by default):
```sql
UPDATE ctf_settings SET value = 'true' WHERE key = 'registration_open';
```

### At CTF Start

Publish all challenges at once:
```sql
UPDATE challenges SET is_visible = true WHERE is_visible = false;
```

Or publish them individually by clicking the **HIDDEN** badge in the Admin panel.

Post a welcome announcement via `POST /api/admin?resource=announcements`.

### During the CTF

**Monitor solve rates:**
```sql
SELECT c.title, c.solve_count, c.points
FROM challenges c
WHERE c.is_visible = true
ORDER BY c.solve_count DESC;
```

**Check for suspicious fast-flagging:**
```sql
SELECT u.username, COUNT(*) AS correct_solves, MIN(s.submitted_at) AS first_solve
FROM submissions s
JOIN profiles u ON u.id = s.user_id
WHERE s.is_correct = true
GROUP BY u.username
ORDER BY correct_solves DESC, first_solve ASC;
```

**View all incorrect attempts on a specific challenge (looking for flag guessing):**
```sql
SELECT u.username, s.flag_attempt, s.submitted_at
FROM submissions s
JOIN profiles u ON u.id = s.user_id
WHERE s.challenge_id = '<uuid>'
  AND s.is_correct = false
ORDER BY s.submitted_at DESC
LIMIT 50;
```

**Emergency: hide a challenge with an error:**
```sql
UPDATE challenges SET is_visible = false WHERE title = 'Broken Challenge';
```

### After the CTF

**Take a final scoreboard snapshot:**
```sql
-- Top 10 individual players
SELECT username, score, solves FROM v_user_leaderboard LIMIT 10;

-- Top 10 teams
SELECT name, score, solves FROM v_team_leaderboard LIMIT 10;
```

**Close registration:**
```sql
UPDATE ctf_settings SET value = 'false' WHERE key = 'registration_open';
```

**Export all data for records:**
In Supabase Dashboard → Database → Backups, or use `pg_dump` via the Supabase CLI.

---

## 18. Security Hardening

### ⚠️ Hash Flags Before Production

Currently flags are stored in plaintext in the `challenges.flag` column. If your database is ever compromised, all flags are exposed. Hash them with bcrypt via `pgcrypto`:

**Store a hashed flag:**
```sql
-- Enable pgcrypto (already available in Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Insert/update with hash
UPDATE challenges
SET flag = crypt('CTF{my_real_flag}', gen_salt('bf', 8))
WHERE id = 'uuid...';
```

**Update `api/submit.js` to compare hashes:**
```javascript
// Replace:
const is_correct = flag.trim() === challenge.flag;

// With:
const { data: check } = await supabase
  .from("challenges")
  .select("crypt($1, flag) = flag AS match", { flag: flag.trim() })
  // Actually, use a PostgreSQL RPC for this:
  // (see below)
```

Since Supabase JS doesn't support inline SQL expressions, create an RPC:
```sql
CREATE OR REPLACE FUNCTION check_flag(p_challenge_id UUID, p_flag TEXT)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$
  SELECT crypt(p_flag, flag) = flag
  FROM challenges
  WHERE id = p_challenge_id AND is_visible = true;
$$;
```

Then in `api/submit.js`:
```javascript
const { data } = await supabase.rpc('check_flag', {
  p_challenge_id: challenge_id,
  p_flag: flag.trim()
});
const is_correct = data === true;
```

---

### Protect the Service Key

The `SUPABASE_SERVICE_KEY` must **never** appear in:
- Frontend source code
- `vercel.json` directly (use `@secret_name` references)
- Git commits (add `.env` and `.env.local` to `.gitignore`)
- Browser network requests

Rotate it immediately in Supabase Dashboard → Settings → API if it is ever exposed.

---

### Replace In-Memory Rate Limiting

For multi-instance production deployments, use Upstash Redis:

```bash
npm install @upstash/ratelimit @upstash/redis
```

```javascript
// api/submit.js — replace the Map-based rate limiter with:
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(5, "30 s"),
});

// In handler:
const { success } = await ratelimit.limit(`submit:${user.id}:${challenge_id}`);
if (!success) return res.status(429).json({ error: "Submitting too fast" });
```

Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to Vercel environment variables (free tier available at [upstash.com](https://upstash.com)).

---

### Supabase Auth Hardening

In Supabase Dashboard → Authentication → Settings:

| Setting | Recommendation |
|---|---|
| **Enable email confirmations** | Enable for public CTFs to prevent throwaway accounts |
| **Rate limiting** | Supabase already rate-limits auth endpoints — confirm it's on |
| **Allowed email domains** | If this is an internal CTF, restrict to your company domain |
| **Session timeout** | Set to match your competition duration |

---

### HTTP Security Headers

Add to `vercel.json`:

```json
"headers": [
  {
    "source": "/(.*)",
    "headers": [
      { "key": "X-Frame-Options",           "value": "DENY" },
      { "key": "X-Content-Type-Options",    "value": "nosniff" },
      { "key": "X-XSS-Protection",          "value": "1; mode=block" },
      { "key": "Referrer-Policy",           "value": "strict-origin-when-cross-origin" },
      { "key": "Permissions-Policy",        "value": "camera=(), microphone=(), geolocation=()" },
      {
        "key": "Content-Security-Policy",
        "value": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' fonts.googleapis.com; font-src fonts.gstatic.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co;"
      }
    ]
  }
]
```

---

### Input Validation

The API currently trusts that required fields exist but does not validate formats. For production, add field validation in each serverless function:

```javascript
// Example validation for POST /api/submit
const { challenge_id, flag } = req.body;
if (typeof challenge_id !== 'string' || !/^[0-9a-f-]{36}$/.test(challenge_id))
  return res.status(400).json({ error: "Invalid challenge_id" });
if (typeof flag !== 'string' || flag.length > 512)
  return res.status(400).json({ error: "Invalid flag" });
```

---

## 19. Cost & Scaling

### Free Tier Limits

| Service | Free tier | Typical small CTF usage |
|---|---|---|
| **Supabase** | 500 MB DB, 50 000 MAU, 5 GB bandwidth, 500 MB storage | ~5 MB DB, < 500 users, well within limits |
| **Vercel (Hobby)** | 100 GB bandwidth, unlimited serverless invocations | 50–200 players generating < 10 GB traffic |
| **Total cost** | **$0** | Runs free for most CTF events |

### When You Need to Upgrade

| Scenario | Service | Action |
|---|---|---|
| > 500 concurrent players | Supabase | Upgrade to Pro ($25/mo) for connection pooling (PgBouncer) |
| > 50 000 registered users | Supabase | Upgrade for MAU limits |
| > 100 GB static asset bandwidth | Vercel | Upgrade to Pro ($20/mo) |
| Multi-region low latency | Vercel | Upgrade to Pro for Edge Functions |
| Reliable rate limiting | Upstash | Free tier (10 000 req/day) or $10/mo |

### Performance Notes

- **Challenge board:** Loads all challenges in one request. Fine for up to ~500 challenges.
- **Scoreboard:** Queries a pre-aggregated PostgreSQL view — fast even with thousands of submissions.
- **Serverless cold starts:** ~200–400ms for the first request after inactivity. Subsequent requests are warm. Not an issue for a CTF where players are actively submitting.
- **Flag submission:** 4–5 sequential Supabase queries. ~100–200ms round-trip on a warm function. Acceptable for a CTF.

---

## 20. Troubleshooting

### Registration fails silently

**Symptom:** Clicking Register shows no error but nothing happens.

**Cause:** Supabase Auth email confirmation is enabled. The user received a confirmation email but hasn't clicked the link.

**Fix:** In Supabase Dashboard → Authentication → Settings → **disable email confirmations** for the CTF. Or check the user in Authentication → Users and confirm them manually.

---

### "Invalid token" on API calls after login

**Symptom:** Login succeeds, but every API call returns 401 Invalid token.

**Cause A:** `SUPABASE_SERVICE_KEY` environment variable is missing or wrong in Vercel (or `.env` locally).

**Cause B:** The frontend is using the wrong `VITE_SUPABASE_URL` — the JWT is signed for a different project.

**Fix:** Double-check all four environment variables. Ensure `SUPABASE_URL` and `VITE_SUPABASE_URL` point to the same project.

---

### Profile not created after signup

**Symptom:** User can log in but gets errors when the app tries to load their profile.

**Cause:** The `trg_new_user` trigger / `handle_new_user()` function didn't run or failed silently.

**Check:**
```sql
-- In Supabase SQL Editor
SELECT tgname FROM pg_trigger WHERE tgname = 'trg_new_user';
-- Should return one row

-- Check if profile exists
SELECT * FROM profiles WHERE id = (SELECT id FROM auth.users WHERE email = 'user@example.com');
```

**Fix:** If the trigger is missing, re-run `001_schema.sql`. If the profile is missing, insert it manually:
```sql
INSERT INTO profiles (id, username, avatar_seed)
SELECT id, split_part(email, '@', 1), split_part(email, '@', 1)
FROM auth.users
WHERE email = 'user@example.com'
ON CONFLICT (id) DO NOTHING;
```

---

### Scores not updating after correct submission

**Symptom:** Flag submission returns `{ correct: true }` but the user's score doesn't change.

**Check the trigger:**
```sql
SELECT tgname FROM pg_trigger WHERE tgname = 'trg_correct_submission';

-- Manually verify a submission was inserted correctly
SELECT * FROM submissions
WHERE user_id = '<user-id>' AND is_correct = true
ORDER BY submitted_at DESC LIMIT 5;

-- Check the score directly
SELECT score FROM profiles WHERE id = '<user-id>';
```

**Fix:** If the trigger is missing, re-run the schema migration. If the submission row has `points_earned = 0`, check that the API is setting it correctly.

---

### Admin panel shows "Forbidden"

**Symptom:** Admin nav item doesn't appear, or API calls return 403.

**Cause:** The user's `role` is still `'player'` in the `profiles` table.

**Fix:**
```sql
SELECT make_admin('your@email.com');
```

Then **log out and log back in** — the session JWT was issued before the role change and still contains `role: 'player'`. A fresh login picks up the updated role from the database.

---

### `vercel dev` — API functions not found

**Symptom:** `GET http://localhost:3000/api/challenges` returns 404.

**Cause:** Vercel CLI is not detecting the `api/` directory.

**Fix:** Make sure you are running `vercel dev` from the **project root** (the directory containing `vercel.json`), not from inside `frontend/`.

---

### Challenge cards showing wrong category order

**Symptom:** Categories appear in alphabetical order instead of the intended order.

**Fix:** Update the `sort_order` values:
```sql
UPDATE categories SET sort_order = 1 WHERE name = 'Web';
UPDATE categories SET sort_order = 2 WHERE name = 'Crypto';
-- etc.
```

---

### Scoreboard shows wrong team scores

**Cause:** Team scores are maintained by the `on_correct_submission` trigger. If submissions were inserted directly into the database (bypassing the trigger), team scores may be out of sync.

**Fix:** Recalculate all team scores from submissions:
```sql
UPDATE teams t
SET score = COALESCE((
  SELECT SUM(s.points_earned)
  FROM submissions s
  WHERE s.team_id = t.id AND s.is_correct = true
), 0);
```

---

*Documentation generated for the Supabase + Vercel CTF Platform. Last updated: 2026.*
