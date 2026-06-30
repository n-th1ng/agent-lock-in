-- School Agent Database Schema
-- Run migrations via: node db/migrate.js

-- Users table (authenticated students/parents/staff)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('student','parent','teacher','admin')),
  display_name TEXT NOT NULL,
  student_id TEXT,
  passcode_hash TEXT UNIQUE,
  school_year TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  last_login TEXT
);

-- Sessions for authenticated logins
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  device_info TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Audit log for security tracking
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  action TEXT NOT NULL,
  metadata TEXT,
  timestamp TEXT DEFAULT (datetime('now'))
);

-- Connected users (external integrations like WhatsApp/Facebook)
CREATE TABLE IF NOT EXISTS connected_users (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK(platform IN ('whatsapp','facebook','telegram','discord')),
  platform_user_id TEXT NOT NULL,
  display_name TEXT,
  auth_token_hash TEXT UNIQUE,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  last_seen TEXT,
  metadata TEXT
);

-- Passcodes for user registration
CREATE TABLE IF NOT EXISTS passcodes (
  code TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  used_by TEXT,
  used_at TEXT,
  expires_at TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- School data cache (mirrored from Notion)
CREATE TABLE IF NOT EXISTS school_data (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT,
  summary TEXT,
  archive_url TEXT,
  tags TEXT,
  content TEXT,
  last_edited TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Broadcasts (admin → all users)
CREATE TABLE IF NOT EXISTS broadcasts (
  id TEXT PRIMARY KEY,
  sent_by TEXT NOT NULL,
  platform TEXT NOT NULL,
  message TEXT NOT NULL,
  sent_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (sent_by) REFERENCES users(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_connected_users_platform ON connected_users(platform, platform_user_id);
CREATE INDEX IF NOT EXISTS idx_school_data_source ON school_data(source);
CREATE INDEX IF NOT EXISTS idx_passcodes_active ON passcodes(is_active, expires_at);