#!/usr/bin/env node
/**
 * Auth Token Manager
 * 
 * Generates and manages auth tokens for users connecting to the school agent.
 * 
 * Usage:
 *   node manage-auth.js create <name> <role>   # Create a new user token
 *   node manage-auth.js list                    # List all users
 *   node manage-auth.js revoke <userId>         # Revoke a user's access
 *   node manage-auth.js generate                # Generate a random token
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'connected-users.json');
const TOKENS_FILE = path.join(DATA_DIR, 'auth-tokens.json');

// Ensure data dir
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadJSON(filepath, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function saveJSON(filepath, data) {
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
}

/**
 * Generate a secure random token
 */
function generateToken(length = 32) {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Create a new user with auth token
 */
function createUser(name, role = 'student') {
  const users = loadJSON(USERS_FILE, { users: [] });
  const tokens = loadJSON(TOKENS_FILE, { tokens: [] });
  
  const userId = `user-${Date.now()}`;
  const token = generateToken();
  
  const user = {
    id: userId,
    name: name,
    role: role,
    active: true,
    createdAt: new Date().toISOString(),
    lastSeen: null
  };
  
  const tokenEntry = {
    token: token,
    userId: userId,
    name: name,
    role: role,
    createdAt: new Date().toISOString()
  };
  
  users.users.push(user);
  tokens.tokens.push(tokenEntry);
  
  saveJSON(USERS_FILE, users);
  saveJSON(TOKENS_FILE, tokens);
  
  console.log(`\n✓ User created: ${name}`);
  console.log(`  ID: ${userId}`);
  console.log(`  Role: ${role}`);
  console.log(`  Token: ${token}`);
  console.log(`\nGive this token to the user to authenticate with the school agent.`);
  
  return { userId, token };
}

/**
 * List all users
 */
function listUsers() {
  const users = loadJSON(USERS_FILE, { users: [] });
  
  console.log('\n=== Registered Users ===\n');
  
  if (users.users.length === 0) {
    console.log('No users registered yet.');
    console.log('Use: node manage-auth.js create <name> <role>');
    return;
  }
  
  users.users.forEach((user, i) => {
    console.log(`${i + 1}. ${user.name}`);
    console.log(`   ID: ${user.id}`);
    console.log(`   Role: ${user.role}`);
    console.log(`   Active: ${user.active ? 'Yes' : 'No'}`);
    console.log(`   Created: ${user.createdAt}`);
    console.log();
  });
}

/**
 * Revoke a user's access
 */
function revokeUser(userId) {
  const users = loadJSON(USERS_FILE, { users: [] });
  const tokens = loadJSON(TOKENS_FILE, { tokens: [] });
  
  const user = users.users.find(u => u.id === userId);
  if (!user) {
    console.error(`User not found: ${userId}`);
    process.exit(1);
  }
  
  user.active = false;
  
  // Also deactivate all tokens for this user
  tokens.tokens.forEach(t => {
    if (t.userId === userId) t.active = false;
  });
  
  saveJSON(USERS_FILE, users);
  saveJSON(TOKENS_FILE, tokens);
  
  console.log(`✓ User revoked: ${user.name} (${userId})`);
}

/**
 * Generate a standalone token (for testing)
 */
function generateStandaloneToken() {
  const token = generateToken();
  console.log(`\nGenerated token: ${token}`);
  console.log(`Use this token to test the agent.`);
  return token;
}

// CLI
const args = process.argv.slice(2);
const command = args[0];

switch (command) {
  case 'create':
    const name = args[1];
    const role = args[2] || 'student';
    if (!name) {
      console.log('Usage: node manage-auth.js create <name> <role>');
      console.log('  Roles: student, parent, teacher, admin');
      process.exit(1);
    }
    createUser(name, role);
    break;
    
  case 'list':
    listUsers();
    break;
    
  case 'revoke':
    const userId = args[1];
    if (!userId) {
      console.log('Usage: node manage-auth.js revoke <userId>');
      process.exit(1);
    }
    revokeUser(userId);
    break;
    
  case 'generate':
    generateStandaloneToken();
    break;
    
  default:
    console.log('Auth Token Manager');
    console.log('Commands:');
    console.log('  create <name> <role>  - Create a new user with token');
    console.log('  list                   - List all users');
    console.log('  revoke <userId>        - Revoke a user');
    console.log('  generate               - Generate a standalone token');
}

module.exports = { createUser, generateToken, listUsers, revokeUser };
