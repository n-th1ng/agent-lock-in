-- Agent Lock-In: Learner Profile System
-- Extends existing school-agent-project schema

-- ============================================================
-- EDUCATION SYSTEMS REFERENCE TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS education_systems (
  code TEXT PRIMARY KEY,                    -- IGCSE, ALEVEL, IB, DSE, AP, SAT, etc.
  name TEXT NOT NULL,                       -- Full name
  region TEXT NOT NULL,                     -- UK, HK, US, Global, etc.
  stages TEXT NOT NULL,                     -- JSON array e.g. ["Year 10","Year 11"]
  grading_scale TEXT NOT NULL,              -- e.g. "A*-G" or "9-1" or "1-7"
  grading_description TEXT NOT NULL,        -- Description of grading tiers
  exam_structure TEXT NOT NULL,             -- JSON object with paper structure
  syllabus_weightings TEXT NOT NULL,        -- JSON object per subject
  key_dates TEXT NOT NULL,                  -- JSON with exam periods
  common_difficulties TEXT NOT NULL,        -- JSON array of common pain points
  difficulty_ranking TEXT NOT NULL,         -- JSON array by subject
  university_equivalence TEXT NOT NULL,    -- JSON mapping to other systems
  notion_page_id TEXT,                      -- Notion page ID for this system
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- ============================================================
-- AGENT LOCK-IN USERS (separate from school-agent users)
-- ============================================================
CREATE TABLE IF NOT EXISTS lockin_users (
  id TEXT PRIMARY KEY,                      -- username token e.g. A7X2-KP9-MRT3
  password_token TEXT NOT NULL,            -- learning profile code e.g. V-IG4-K9-M-SO-T
  discord_id TEXT UNIQUE,
  created_at INTEGER NOT NULL,              -- Unix timestamp
  last_active INTEGER,
  is_active INTEGER DEFAULT 1
);

-- ============================================================
-- LEARNER PROFILES
-- ============================================================
CREATE TABLE IF NOT EXISTS learner_profiles (
  user_id TEXT PRIMARY KEY REFERENCES lockin_users(id),

  -- VARK Modality
  vark_primary TEXT NOT NULL,               -- V, A, R, K
  vark_secondary TEXT,                      -- Second preference
  vark_score_visual INTEGER DEFAULT 0,
  vark_score_aural INTEGER DEFAULT 0,
  vark_score_readwrite INTEGER DEFAULT 0,
  vark_score_kinesthetic INTEGER DEFAULT 0,

  -- Education System
  education_system TEXT NOT NULL,           -- IGCSE, ALEVEL, IB, DSE, AP, SAT, GCSE, VCE, NCEA
  education_year INTEGER NOT NULL,          -- Year/grade within system (1-6)
  education_board TEXT,                     -- CAIE, Edexcel, Oxford AQA, AQA, Edexcel, etc.
  subjects TEXT NOT NULL,                  -- JSON array e.g. ["Math","Physics","Chemistry"]

  -- Exam dates
  next_exam_date TEXT,                      -- ISO date of next major exam
  exam_session TEXT,                        -- "June 2026", "November 2025", etc.

  -- Gardner Multiple Intelligences
  intelligence_primary TEXT,                 -- L=logical, C=creative, S=social, AR=artistic, E=executive, M=musical, N=natural, I=intrapersonal
  intelligence_secondary TEXT,

  -- Meta-cognition
  meta_cognition TEXT NOT NULL,             -- H, M, L (High/Medium/Low)

  -- Study preferences
  study_mode TEXT NOT NULL,                 -- SO=solo, GP=group, MX=mixed
  study_timing TEXT NOT NULL,              -- T=timed_sessions, U=untimed, MX=mixed
  content_preference TEXT NOT NULL,         -- TH=theory_first, PR=practical_first, MX=mixed
  best_study_time TEXT NOT NULL,           -- M=morning, A=afternoon, E=evening, N=night
  session_length_minutes INTEGER DEFAULT 45,
  preferred_resource_types TEXT NOT NULL,  -- JSON array: video, text, interactive, practice

  -- Learning challenges / accessibility
  has_dyslexia INTEGER DEFAULT 0,
  has_adhd INTEGER DEFAULT 0,
  has_anxiety INTEGER DEFAULT 0,
  other_learning_needs TEXT,

  -- Raw quiz responses stored for re-analysis
  raw_quiz_data TEXT NOT NULL,             -- JSON blob of all answers
  quiz_completed_at INTEGER,               -- Unix timestamp

  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- ============================================================
-- STUDY SESSIONS (for analytics)
-- ============================================================
CREATE TABLE IF NOT EXISTS study_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES lockin_users(id),
  subject TEXT NOT NULL,
  topic TEXT,
  session_type TEXT NOT NULL,             -- flashcard, past_paper, review, taught
  duration_minutes INTEGER NOT NULL,
  start_time INTEGER NOT NULL,             -- Unix timestamp
  end_time INTEGER,
  difficulties TEXT,                       -- JSON array of topics struggled with
  resources_used TEXT,                      -- JSON array
  perceived_effectiveness INTEGER,         -- 1-5 self rating
  notes TEXT,
  FOREIGN KEY (user_id) REFERENCES lockin_users(id)
);

-- ============================================================
-- QUIZ SESSIONS (for tracking quiz attempts)
-- ============================================================
CREATE TABLE IF NOT EXISTS quiz_sessions (
  id TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  stage TEXT NOT NULL,                     -- vark, education, intelligences, metacog, study_prefs, complete
  question_index INTEGER DEFAULT 0,
  answers TEXT NOT NULL,                   -- JSON blob of answers so far
  started_at INTEGER NOT NULL,             -- Unix timestamp
  completed_at INTEGER,
  FOREIGN KEY (discord_id) REFERENCES lockin_users(discord_id)
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_lockin_users_discord ON lockin_users(discord_id);
CREATE INDEX IF NOT EXISTS idx_learner_profiles_edu ON learner_profiles(education_system, education_year);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user ON study_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_study_sessions_subject ON study_sessions(subject);
CREATE INDEX IF NOT EXISTS idx_quiz_sessions_discord ON quiz_sessions(discord_id);