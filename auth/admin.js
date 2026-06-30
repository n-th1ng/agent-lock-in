// Admin CLI for managing users and passcodes
// Usage: node auth/admin.js <command> [args]

const { db, runMigration } = require('../db/client');
const crypto = require('crypto');
const { hashPasscode, generatePasscode, getUserSessions } = require('./index');

const COMMANDS = {
  create: async function(args) {
    const role = args[0];
    const name = args[1];
    const studentId = args[2] || null;
    const schoolYear = args[3] ? parseInt(args[3]) : null;
    
    if (!role || !name) {
      console.log('Usage: create <student|parent> <name> [student_id] [school_year]');
      return;
    }
    
    if (!['student', 'parent'].includes(role)) {
      console.log('Role must be "student" or "parent"');
      return;
    }
    
    // Generate passcode
    const passcode = generatePasscode();
    const passcodeHash = hashPasscode(passcode);
    
    try {
      const result = await db.execute({
        sql: `INSERT INTO users (passcode_hash, role, display_name, student_id, school_year) VALUES (?, ?, ?, ?, ?)`,
        args: [passcodeHash, role, name, studentId, schoolYear]
      });
      
      console.log('\n✅ User created!');
      console.log(`   Role: ${role}`);
      console.log(`   Name: ${name}`);
      if (studentId) console.log(`   Student ID: ${studentId}`);
      if (schoolYear) console.log(`   Year: ${schoolYear}`);
      console.log(`   Passcode: ${passcode}`);
      console.log('\n⚠️  Save this passcode! It will never be shown again.\n');
    } catch (err) {
      if (err.message?.includes('UNIQUE')) {
        console.log('Error: Passcode collision (very rare). Try again.');
      } else {
        console.log('Error:', err.message);
      }
    }
  },
  
  list: async function() {
    const result = await db.execute(
      'SELECT id, role, display_name, school_year, is_active, created_at, last_login FROM users ORDER BY created_at'
    );
    
    if (result.rows.length === 0) {
      console.log('No users yet.');
      return;
    }
    
    console.log('\nUsers:');
    console.log('─'.repeat(70));
    for (const u of result.rows) {
      const status = u.is_active ? '✅' : '❌';
      const lastLogin = u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never';
      console.log(`${status} ${u.display_name} (${u.role}) - Year ${u.school_year || '?'} - Last login: ${lastLogin}`);
    }
    console.log('─'.repeat(70));
    console.log(`Total: ${result.rows.length} users\n`);
  },
  
  disable: async function(args) {
    const name = args[0];
    if (!name) {
      console.log('Usage: disable <name>');
      return;
    }
    
    const result = await db.execute({
      sql: `UPDATE users SET is_active = 0 WHERE display_name = ?`,
      args: [name]
    });
    
    if (result.changes > 0) {
      // Revoke all sessions
      await db.execute({
        sql: `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE display_name = ?)`,
        args: [name]
      });
      console.log(`✅ ${name} disabled and sessions revoked.`);
    } else {
      console.log(`User "${name}" not found.`);
    }
  },
  
  enable: async function(args) {
    const name = args[0];
    if (!name) {
      console.log('Usage: enable <name>');
      return;
    }
    
    const result = await db.execute({
      sql: `UPDATE users SET is_active = 1 WHERE display_name = ?`,
      args: [name]
    });
    
    if (result.changes > 0) {
      console.log(`✅ ${name} re-enabled.`);
    } else {
      console.log(`User "${name}" not found.`);
    }
  },
  
  'reset-passcode': async function(args) {
    const name = args[0];
    if (!name) {
      console.log('Usage: reset-passcode <name>');
      return;
    }
    
    const passcode = generatePasscode();
    const passcodeHash = hashPasscode(passcode);
    
    const result = await db.execute({
      sql: `UPDATE users SET passcode_hash = ? WHERE display_name = ?`,
      args: [passcodeHash, name]
    });
    
    if (result.changes > 0) {
      // Revoke all sessions (force re-login)
      await db.execute({
        sql: `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE display_name = ?)`,
        args: [name]
      });
      console.log(`\n✅ Passcode reset for ${name}`);
      console.log(`   New passcode: ${passcode}`);
      console.log(`   (Sessions revoked - must re-login)\n`);
    } else {
      console.log(`User "${name}" not found.`);
    }
  },
  
  audit: async function(args) {
    const limit = parseInt(args[0]) || 20;
    const result = await db.execute({
      sql: `SELECT a.timestamp, a.action, u.display_name, a.metadata
            FROM audit_log a LEFT JOIN users u ON a.user_id = u.id
            ORDER BY a.timestamp DESC LIMIT ?`,
      args: [limit]
    });
    
    console.log(`\nLast ${limit} audit events:`);
    console.log('─'.repeat(70));
    for (const log of result.rows) {
      const user = log.display_name || 'Unknown';
      const time = new Date(log.timestamp).toLocaleString();
      console.log(`${time} | ${log.action.padEnd(15)} | ${user}`);
    }
    console.log('─'.repeat(70));
  }
};

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const commandArgs = args.slice(1);
  
  // Run migration first
  await runMigration();
  
  if (!command || command === 'help') {
    console.log('\nSchool Agent Admin CLI');
    console.log('─────────────────────');
    console.log('Commands:');
    console.log('  create <role> <name> [student_id] [year]  - Create user');
    console.log('  list                                       - List all users');
    console.log('  disable <name>                             - Disable user');
    console.log('  enable <name>                              - Enable user');
    console.log('  reset-passcode <name>                      - Generate new passcode');
    console.log('  audit [count]                              - View recent activity');
    console.log('  help                                       - Show this help\n');
    return;
  }
  
  if (COMMANDS[command]) {
    await COMMANDS[command](commandArgs);
  } else {
    console.log(`Unknown command: ${command}. Run "help" for options.`);
  }
  
  process.exit(0);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
