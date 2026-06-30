// Authentication module for School Agent
const crypto = require('crypto');
const { db } = require('../db/client');

const SESSION_EXPIRY_DAYS = 30;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

// Hash a passcode with SHA-256
function hashPasscode(passcode) {
  return crypto.createHash('sha256').update(passcode.trim().toUpperCase()).digest('hex');
}

// Generate a random session token
function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Hash a session token for storage
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Generate a human-friendly passcode like OCEAN-TIGER-MOON-7731
function generatePasscode() {
  const adjectives = ['OCEAN', 'SOLAR', 'ARCTIC', 'COSMIC', 'GOLDEN', 'SILVER', 'BRAVE', 'QUICK', 'CALM', 'WISE'];
  const nouns = ['TIGER', 'EAGLE', 'WOLF', 'FALCON', 'BEAR', 'FOX', 'HAWK', 'DEER', 'LION', 'WHALE'];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${adj}-${noun}-${num}`;
}

// Check if user is rate limited
async function isRateLimited(userId) {
  const cutoff = new Date(Date.now() - LOCKOUT_MINUTES * 60 * 1000).toISOString();
  const result = await db.execute({
    sql: `SELECT COUNT(*) as attempts FROM audit_log 
          WHERE user_id = ? AND action = 'login_failed' AND timestamp > ?`,
    args: [userId, cutoff]
  });
  return result.rows[0].attempts >= MAX_LOGIN_ATTEMPTS;
}

// Validate a passcode and return user
async function validatePasscode(passcode) {
  const hash = hashPasscode(passcode);
  
  const result = await db.execute({
    sql: `SELECT id, role, display_name, student_id, school_year, is_active 
          FROM users WHERE passcode_hash = ?`,
    args: [hash]
  });
  
  if (result.rows.length === 0) {
    // Log failed attempt (no user_id since we don't know who)
    await db.execute({
      sql: `INSERT INTO audit_log (user_id, action, metadata) VALUES (NULL, 'login_failed', ?)`,
      args: [JSON.stringify({ passcode_hash: hash.substring(0, 8) + '...', reason: 'unknown_passcode' })]
    });
    return { success: false, error: 'Invalid passcode' };
  }
  
  const user = result.rows[0];
  
  if (!user.is_active) {
    return { success: false, error: 'Account disabled. Contact administrator.' };
  }
  
  // Check rate limit
  if (await isRateLimited(user.id)) {
    return { success: false, error: `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.` };
  }
  
  return { success: true, user };
}

// Create a session for a user
async function createSession(userId, deviceInfo = 'Discord') {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
  
  await db.execute({
    sql: `INSERT INTO sessions (user_id, token_hash, expires_at, device_info) VALUES (?, ?, ?, ?)`,
    args: [userId, tokenHash, expiresAt, deviceInfo]
  });
  
  // Update last_login
  await db.execute({
    sql: `UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?`,
    args: [userId]
  });
  
  // Log successful login
  await db.execute({
    sql: `INSERT INTO audit_log (user_id, action, metadata) VALUES (?, 'login', ?)`,
    args: [userId, JSON.stringify({ device: deviceInfo })]
  });
  
  return { token, expiresAt };
}

// Validate a session token
async function validateSession(token) {
  if (!token) return null;
  
  const tokenHash = hashToken(token);
  const now = new Date().toISOString();
  
  const result = await db.execute({
    sql: `SELECT u.id, u.role, u.display_name, u.student_id, u.school_year, s.expires_at
          FROM sessions s JOIN users u ON s.user_id = u.id
          WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1`,
    args: [tokenHash, now]
  });
  
  if (result.rows.length === 0) return null;
  return result.rows[0];
}

// Revoke a session (logout)
async function revokeSession(token) {
  const tokenHash = hashToken(token);
  await db.execute({
    sql: `DELETE FROM sessions WHERE token_hash = ?`,
    args: [tokenHash]
  });
  return true;
}

// Get user's active sessions
async function getUserSessions(userId) {
  const result = await db.execute({
    sql: `SELECT id, created_at, expires_at, device_info FROM sessions WHERE user_id = ?`,
    args: [userId]
  });
  return result.rows;
}

module.exports = {
  hashPasscode,
  generateSessionToken,
  generatePasscode,
  validatePasscode,
  createSession,
  validateSession,
  revokeSession,
  getUserSessions,
  SESSION_EXPIRY_DAYS
};
