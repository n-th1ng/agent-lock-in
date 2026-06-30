/**
 * Google Chat Integration for School Agent
 * 
 * Uses the service account to:
 * - Post messages to a Google Chat space
 * - Reply to messages
 * - Handle @mentions
 * 
 * Requires: credentials/google-chat-service-account.json
 */

const fs = require('fs');
const path = require('path');

// Paths
const CREDENTIALS_PATH = path.join(__dirname, '..', 'credentials', 'google-chat-service-account.json');
const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'google-chat-config.json');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * Load service account credentials
 */
function loadCredentials() {
  try {
    return JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
  } catch (e) {
    console.error(`Failed to load credentials from ${CREDENTIALS_PATH}:`, e.message);
    return null;
  }
}

/**
 * Get access token using service account
 * Uses JWT assertion flow (no user consent needed)
 */
async function getAccessToken(credentials) {
  const jwt = require('jsonwebtoken');
  
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: credentials.client_email,
    scope: 'https://www.googleapis.com/auth/chat.bot',
    aud: credentials.token_uri,
    exp: now + 3600,
    iat: now
  };
  
  const token = jwt.sign(payload, credentials.private_key, { algorithm: 'RS256' });
  
  const response = await fetch(credentials.token_uri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: token
    })
  });
  
  const data = await response.json();
  return data.access_token;
}

/**
 * Post a message to a Google Chat space
 * @param {string} spaceId - The space ID (spaces/XXXXX or just the ID)
 * @param {string} message - The message text
 * @param {object} options - Additional options (threadKey, cards, etc.)
 */
async function postMessage(spaceId, message, options = {}) {
  const credentials = loadCredentials();
  if (!credentials) throw new Error('No credentials found');
  
  const accessToken = await getAccessToken(credentials);
  
  // Normalize space ID
  const space = spaceId.startsWith('spaces/') ? spaceId : `spaces/${spaceId}`;
  
  const body = {
    text: message
  };
  
  // Add thread key if replying
  if (options.threadKey) {
    body.threadKey = options.threadKey;
  }
  
  // Add cards if provided
  if (options.cards) {
    body.cards = options.cards;
  }
  
  const url = `https://chat.googleapis.com/v1/${space}/messages`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Chat API error: ${response.status} - ${error}`);
  }
  
  return await response.json();
}

/**
 * Post a message with card UI (rich formatting)
 */
async function postCardMessage(spaceId, header, sections, options = {}) {
  const card = {
    header: {
      title: header.title,
      subtitle: header.subtitle || '',
      imageUrl: header.imageUrl || '',
      imageStyle: 'IMAGE' // or 'AVATAR'
    },
    sections: sections.map(section => ({
      header: section.header || '',
      widgets: section.widgets || []
    }))
  };
  
  return postMessage(spaceId, '', { ...options, cards: [card] });
}

/**
 * Create a rich announcement card
 */
function createAnnouncementCard(announcement) {
  return {
    title: '📢 New School Announcement',
    subtitle: new Date(announcement.date).toLocaleDateString(),
    imageUrl: '',
    imageStyle: 'IMAGE'
  };
}

/**
 * List spaces the bot has access to
 */
async function listSpaces() {
  const credentials = loadCredentials();
  if (!credentials) throw new Error('No credentials found');
  
  const accessToken = await getAccessToken(credentials);
  
  const response = await fetch('https://chat.googleapis.com/v1/spaces', {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Chat API error: ${response.status} - ${error}`);
  }
  
  const data = await response.json();
  return data.spaces || [];
}

/**
 * Get messages from a space
 */
async function getMessages(spaceId, limit = 10) {
  const credentials = loadCredentials();
  if (!credentials) throw new Error('No credentials found');
  
  const accessToken = await getAccessToken(credentials);
  const space = spaceId.startsWith('spaces/') ? spaceId : `spaces/${spaceId}`;
  
  const url = `https://chat.googleapis.com/v1/${space}/messages?pageSize=${limit}`;
  
  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Chat API error: ${response.status} - ${error}`);
  }
  
  const data = await response.json();
  return data.messages || [];
}

/**
 * Save/update Google Chat configuration
 */
function saveConfig(config) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

/**
 * Load Google Chat configuration
 */
function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch (e) {
    return {
      defaultSpaceId: null,
      announceSpaceId: null,
      createdAt: new Date().toISOString()
    };
  }
}

/**
 * Test connection and list available spaces
 */
async function testConnection() {
  console.log('Testing Google Chat connection...');
  
  const credentials = loadCredentials();
  if (!credentials) {
    console.error('❌ No credentials found at:', CREDENTIALS_PATH);
    return false;
  }
  
  console.log('✓ Credentials loaded');
  console.log(`  Service account: ${credentials.client_email}`);
  
  try {
    const spaces = await listSpaces();
    console.log(`✓ Connected! Found ${spaces.length} space(s):`);
    
    spaces.forEach(space => {
      console.log(`  - ${space.displayName} (${space.name})`);
    });
    
    if (spaces.length === 0) {
      console.log('\n⚠ No spaces found. Make sure to:');
      console.log('  1. Create a Google Chat space');
      console.log(`  2. Add ${credentials.client_email} as a member`);
      console.log('  3. Give it "Post" permission');
    }
    
    return true;
  } catch (e) {
    console.error('❌ Connection failed:', e.message);
    return false;
  }
}

// CLI interface
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];
  
  switch (command) {
    case 'test':
      testConnection().then(() => process.exit(0));
      break;
      
    case 'spaces':
      listSpaces().then(spaces => {
        console.log(JSON.stringify(spaces, null, 2));
        process.exit(0);
      }).catch(e => {
        console.error(e.message);
        process.exit(1);
      });
      break;
      
    case 'send':
      const spaceId = args[1];
      const message = args.slice(2).join(' ');
      if (!spaceId || !message) {
        console.log('Usage: node google-chat.js send <space-id> <message>');
        process.exit(1);
      }
      postMessage(spaceId, message).then(result => {
        console.log('Message sent:', result.name);
        process.exit(0);
      }).catch(e => {
        console.error(e.message);
        process.exit(1);
      });
      break;
      
    case 'config':
      const config = loadConfig();
      console.log(JSON.stringify(config, null, 2));
      break;
      
    default:
      console.log('Google Chat Integration');
      console.log('Commands:');
      console.log('  test          - Test connection and list spaces');
      console.log('  spaces        - List available spaces');
      console.log('  send <id> <msg> - Send a message to a space');
      console.log('  config        - Show current configuration');
  }
}

module.exports = {
  postMessage,
  postCardMessage,
  listSpaces,
  getMessages,
  testConnection,
  saveConfig,
  loadConfig,
  getAccessToken,
  loadCredentials
};
