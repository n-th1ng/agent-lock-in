// Turso database client
const { createClient } = require('@libsql/client');

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || 'libsql://school-agent-n-th1ng.aws-ap-northeast-1.turso.io',
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function runMigration() {
  const fs = require('fs');
  const sql = fs.readFileSync(__dirname + '/schema.sql', 'utf8');
  
  // Split by semicolons, remove comments, and run each statement
  const statements = sql
    .split('\n')
    .filter(line => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);
  
  for (const stmt of statements) {
    try {
      await db.execute(stmt);
    } catch (e) {
      // Ignore "already exists" errors
      if (!e.message?.includes('already exists') && !e.message?.includes('UNIQUE constraint')) {
        console.error('Migration error:', e.message);
      }
    }
  }
  console.log('Migration complete');
}

module.exports = { db, runMigration };
