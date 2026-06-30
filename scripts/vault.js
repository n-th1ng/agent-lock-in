#!/usr/bin/env node
/**
 * Token Vault - Secure storage for API tokens
 * Usage: node vault.js <set|get|list|delete|export> [name] [value]
 */

const fs = require('fs');
const path = require('path');

const VAULT_PATH = path.join(process.env.HOME || '/root', '.hermes', 'tokens.json');

function loadTokens() {
  try {
    return JSON.parse(fs.readFileSync(VAULT_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveTokens(tokens) {
  const dir = path.dirname(VAULT_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(VAULT_PATH, JSON.stringify(tokens, null, 2));
  fs.chmodSync(VAULT_PATH, 0o600);
}

function maskToken(token) {
  if (!token || token.length < 8) return '***';
  return token.substring(0, 4) + '...' + token.substring(token.length - 4);
}

const [,, command, name, value] = process.argv;

switch (command) {
  case 'set':
    if (!name || !value) {
      console.log('Usage: vault.js set <name> <token>');
      process.exit(1);
    }
    const tokens = loadTokens();
    tokens[name] = value;
    saveTokens(tokens);
    console.log(`✅ Token "${name}" stored (${value.length} chars)`);
    break;

  case 'get':
    if (!name) {
      console.log('Usage: vault.js get <name>');
      process.exit(1);
    }
    const allTokens = loadTokens();
    if (allTokens[name]) {
      process.stdout.write(allTokens[name]);
    } else {
      console.error(`Token "${name}" not found`);
      process.exit(1);
    }
    break;

  case 'list':
    const current = loadTokens();
    const names = Object.keys(current);
    if (names.length === 0) {
      console.log('No tokens stored.');
    } else {
      console.log('Stored tokens:');
      for (const n of names) {
        console.log(`  • ${n} (${current[n].length} chars)`);
      }
    }
    break;

  case 'delete':
    if (!name) {
      console.log('Usage: vault.js delete <name>');
      process.exit(1);
    }
    const toModify = loadTokens();
    if (toModify[name]) {
      delete toModify[name];
      saveTokens(toModify);
      console.log(`🗑️ Token "${name}" deleted.`);
    } else {
      console.log(`Token "${name}" not found.`);
    }
    break;

  case 'export':
    const exportTokens = loadTokens();
    for (const [k, v] of Object.entries(exportTokens)) {
      console.log(`${k.toUpperCase()}=${v}`);
    }
    break;

  case 'env':
    const envTokens = loadTokens();
    for (const [k, v] of Object.entries(envTokens)) {
      console.log(`export ${k.toUpperCase()}="${v}"`);
    }
    break;

  default:
    console.log('Token Vault Commands:');
    console.log('  set <name> <token>   Store a token');
    console.log('  get <name>           Get a token value');
    console.log('  list                 List stored tokens');
    console.log('  delete <name>        Delete a token');
    console.log('  export               Export as KEY=VALUE');
}
