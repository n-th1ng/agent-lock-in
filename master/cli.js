#!/usr/bin/env node
/**
 * AIS Master Agent CLI
 *
 * Usage:
 *   node master/cli.js publish <message>   Broadcast to all connected users
 *   node master/cli.js status              Show system status
 *   node master/cli.js users              List registered users
 *   node master/cli.js generate-passcode <name> <role>
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { db } = require('../db/client');
const { generatePasscode, validatePasscode } = require('../auth');

async function getUserCount() {
  const r = await db.execute('SELECT COUNT(*) as c FROM users WHERE is_active = 1');
  return r.rows[0].c;
}

async function getSessionCount() {
  const r = await db.execute("SELECT COUNT(*) as c FROM sessions WHERE expires_at > datetime('now')");
  return r.rows[0].c;
}

async function getConnectedUserCount() {
  const r = await db.execute('SELECT COUNT(*) as c FROM connected_users WHERE is_active = 1');
  return r.rows[0].c;
}

async function listUsers() {
  const r = await db.execute('SELECT id, display_name, role, school_year, is_active, last_login FROM users ORDER BY created_at DESC LIMIT 50');
  return r.rows;
}

async function generatePasscodes(count = 1) {
  const passcodes = [];
  for (let i = 0; i < count; i++) {
    const code = generatePasscode();
    const hash = require('crypto')
      .createHash('sha256')
      .update(code.trim().toUpperCase())
      .digest('hex');

    await db.execute({
      sql: `INSERT INTO users (id, role, display_name, passcode_hash, is_active)
            VALUES (?, 'student', ?, ?, 1)`,
      args: [`user-${Date.now()}-${i}`, `Student ${i + 1}`, hash]
    });

    passcodes.push(code);
  }
  return passcodes;
}

const [,, command, ...args] = process.argv;

(async () => {
  switch (command) {
    case 'status': {
      const [users, sessions, connected] = await Promise.all([
        getUserCount(), getSessionCount(), getConnectedUserCount()
      ]);
      console.log('╔══════════════════════════════════════╗');
      console.log('║     AIS Master Agent — Status      ║');
      console.log('╠══════════════════════════════════════╣');
      console.log(`║  Active users:        ${String(users).padEnd(10)}║`);
      console.log(`║  Active sessions:     ${String(sessions).padEnd(10)}║`);
      console.log(`║  Connected platforms: ${String(connected).padEnd(10)}║`);
      console.log('╚══════════════════════════════════════╝');
      break;
    }

    case 'users': {
      const users = await listUsers();
      if (users.length === 0) {
        console.log('No users yet. Run: node master/cli.js generate-passcode <count>');
        break;
      }
      console.log(`\n=== Registered Users (${users.length}) ===\n`);
      users.forEach(u => {
        console.log(`• ${u.display_name} | ${u.role} | ${u.school_year || 'N/A'} | last: ${u.last_login || 'never'}`);
      });
      break;
    }

    case 'generate-passcode': {
      const count = parseInt(args[0]) || 1;
      const codes = await generatePasscodes(count);
      console.log('\n✅ Generated passcodes:\n');
      codes.forEach(code => {
        console.log(`   ${code}`);
      });
      console.log('\nShare these with students. First login sets their name.');
      break;
    }

    case 'publish': {
      const message = args.join(' ');
      if (!message) {
        console.log('Usage: node master/cli.js publish <message>');
        process.exit(1);
      }
      // TODO: Forward to user-agents via WebSocket
      console.log(`[PUBLISH] Would broadcast: ${message}`);
      console.log('(User-agent WebSocket relay not yet connected)');
      break;
    }

    default:
      console.log('AIS Master Agent CLI');
      console.log('Commands:');
      console.log('  status                  Show system status');
      console.log('  users                   List registered users');
      console.log('  generate-passcode [n]   Generate n passcodes (default: 1)');
      console.log('  publish <message>       Broadcast message to all users');
  }
})().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});