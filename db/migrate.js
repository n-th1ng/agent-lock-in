#!/usr/bin/env node
// db/migrate.js — Run database migrations

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { db } = require('./client');

async function migrate() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const statements = sql
    .split('\n')
    .filter(line => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  console.log(`Running ${statements.length} migration statements...`);

  let success = 0, errors = 0;
  for (const stmt of statements) {
    try {
      await db.execute(stmt);
      success++;
    } catch (e) {
      if (!e.message?.includes('already exists') && !e.message?.includes('UNIQUE constraint')) {
        console.error('  ✗ Error:', e.message?.substring(0, 100));
        errors++;
      } else {
        console.log('  ~ Skipped (already exists)');
      }
    }
  }

  console.log(`\nMigration complete: ${success} succeeded, ${errors} errors`);
  process.exit(errors > 0 ? 1 : 0);
}

migrate().catch(e => {
  console.error('Migration fatal:', e.message);
  process.exit(1);
});