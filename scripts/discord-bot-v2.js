/**
 * AIS Discord Bot - Clean rewrite
 * Reads API key directly from file, no env var issues
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const WORKSPACE = path.join(__dirname, '..');
const CREDENTIALS_DIR = path.join(WORKSPACE, 'credentials');
const DATA_DIR = path.join(WORKSPACE, 'data');

// Read credentials DIRECTLY from files
const DISCORD_TOKEN = fs.readFileSync(path.join(CREDENTIALS_DIR, 'discord-token.txt'), 'utf8').trim();
const MIMO_API_KEY = fs.readFileSync(path.join(CREDENTIALS_DIR, 'mimo-api-key.txt'), 'utf8').trim();

console.log(`[START] Discord token length: ${DISCORD_TOKEN.length}`);
console.log(`[START] MiMo API key length: ${MIMO_API_KEY.length}`);

const MIMO_API_URL = 'https://token-plan-sgp.xiaomimimo.com/v1/chat/completions';
const SCHOOL_DATA_FILE = path.join(DATA_DIR, 'school-data.json');
const HIGHLIGHTS_FILE = path.join(DATA_DIR, 'school-highlights.json');

// Conversation history
const conversationHistory = new Map();
const MAX_HISTORY = 10;

function loadJSON(filepath, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

// Call MiMo API using https module
async function callMiMo(messages) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: 'mimo-v2.5',
      messages: messages,
      temperature: 0.7,
      max_tokens: 1000
    });

    const options = {
      hostname: 'token-plan-sgp.xiaomimimo.com',
      port: 443,
      path: '/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MIMO_API_KEY}`,
        'Content-Length': Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        console.log(`[API] Status: ${res.statusCode}`);
        if (res.statusCode !== 200) {
          console.log(`[API] Error response: ${data.substring(0, 200)}`);
          reject(new Error(`API returned ${res.statusCode}`));
          return;
        }
        try {
          const parsed = JSON.parse(data);
          if (parsed.choices && parsed.choices[0]) {
            resolve(parsed.choices[0].message.content);
          } else {
            reject(new Error('No response from model'));
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.write(body);
    req.end();
  });
}

// Agentic task handler
function handleAgenticTask(message) {
  const data = loadJSON(SCHOOL_DATA_FILE, {});
  const msg = message.toLowerCase();

  if (msg.match(/holiday|vacation|break|day off|no school/)) {
    const holidays = data.holidays_2025_2026 || [];
    if (holidays.length > 0) {
      let response = 'School Holidays 2025-2026:\n\n';
      holidays.forEach(h => {
        response += `• ${h.name} — ${h.date}\n`;
      });
      return response;
    }
  }

  if (msg.match(/highlight|headline|weekly news|school news|what.*happened/)) {
    const highlights = loadJSON(HIGHLIGHTS_FILE, []);
    if (highlights.length > 0) {
      const recent = highlights.slice(0, 5);
      let response = 'Recent AIS Highlights:\n\n';
      recent.forEach(h => {
        response += `• ${h.title} (${h.source})\n`;
      });
      return response;
    }
  }

  if (msg.match(/announcement|update/)) {
    const announcements = (data.announcements || []).slice(0, 5);
    if (announcements.length > 0) {
      let response = 'Recent Announcements:\n\n';
      announcements.forEach(a => {
        response += `• ${a.title}\n`;
      });
      return response;
    }
  }

  if (msg.match(/event|happening|coming up|schedule/)) {
    const events = (data.events || data.calendar || []).slice(0, 5);
    if (events.length > 0) {
      let response = 'Upcoming Events:\n\n';
      events.forEach(e => {
        response += `• ${e.title} — ${e.date || 'TBD'}\n`;
      });
      return response;
    }
  }

  return null;
}

// Get school context for AI
function getSchoolContext() {
  const data = loadJSON(SCHOOL_DATA_FILE, {});
  return `You are the AIS School Bot for American International School in Hong Kong.
Help students, parents, and staff with school questions.
Be friendly and conversational.
Current info:
- Announcements: ${(data.announcements || []).slice(0, 3).map(a => a.title).join('; ') || 'None'}
- Events: ${(data.calendar || data.events || []).slice(0, 3).map(e => e.title).join('; ') || 'None'}`;
}

// Discord WebSocket connection
const gateway = require('ws');
let ws;
let heartbeatInterval;
let sequenceNumber = null;
let sessionId = null;

function connectDiscord() {
  console.log('[DISCORD] Connecting to gateway...');
  
  ws = new gateway('wss://gateway.discord.gg/?v=10&encoding=json');

  ws.on('open', () => {
    console.log('[DISCORD] WebSocket opened');
  });

  ws.on('message', async (raw) => {
    const msg = JSON.parse(raw);
    const { op, d, t } = msg;

    if (msg.s) sequenceNumber = msg.s;

    if (op === 10) { // Hello
      heartbeatInterval = setInterval(() => {
        ws.send(JSON.stringify({ op: 1, d: sequenceNumber }));
      }, d.heartbeat_interval);
      
      // Identify
      ws.send(JSON.stringify({
        op: 2,
        d: {
          token: DISCORD_TOKEN,
          intents: 33281, // GUILDS + GUILD_MESSAGES + MESSAGE_CONTENT
          properties: {
            os: 'linux',
            browser: 'hermes',
            device: 'hermes'
          }
        }
      }));
    }

    if (op === 11) { // Heartbeat ACK
      console.log('[DISCORD] Heartbeat ACK');
    }

    if (t === 'READY') {
      sessionId = d.session_id;
      console.log(`[READY] Logged in as ${d.user.username}#${d.user.discriminator}`);
      console.log(`[READY] Bot ID: ${d.user.id}`);
    }

    if (t === 'MESSAGE_CREATE') {
      const { author, content, channel_id, guild_id } = d;
      
      // Ignore bots
      if (author.bot) return;
      
      // Ignore empty messages
      if (!content || content.trim() === '') return;
      
      console.log(`[MSG] ${author.username}: ${content.substring(0, 50)}`);

      // Check for agentic task first
      const agenticResponse = handleAgenticTask(content);
      if (agenticResponse) {
        await sendMessage(channel_id, agenticResponse);
        return;
      }

      // Get conversation history
      const history = conversationHistory.get(channel_id) || [];
      
      // Build messages
      const messages = [
        { role: 'system', content: getSchoolContext() },
        ...history.slice(-MAX_HISTORY),
        { role: 'user', content: content }
      ];

      try {
        console.log('[AI] Calling MiMo API...');
        const response = await callMiMo(messages);
        console.log(`[AI] Response: ${response.substring(0, 100)}...`);
        
        // Update history
        history.push({ role: 'user', content });
        history.push({ role: 'assistant', content: response });
        conversationHistory.set(channel_id, history.slice(-MAX_HISTORY * 2));
        
        await sendMessage(channel_id, response);
      } catch (error) {
        console.error(`[ERROR] ${error.message}`);
        await sendMessage(channel_id, "Sorry, I'm having trouble thinking right now. Try again in a moment!");
      }
    }
  });

  ws.on('close', (code, reason) => {
    console.log(`[DISCORD] Closed: ${code} - ${reason}`);
    clearInterval(heartbeatInterval);
    console.log('[DISCORD] Reconnecting in 5s...');
    setTimeout(connectDiscord, 5000);
  });

  ws.on('error', (error) => {
    console.error(`[DISCORD] Error: ${error.message}`);
  });
}

// Send message to Discord
async function sendMessage(channelId, content) {
  // Discord has 2000 char limit
  if (content.length > 2000) {
    content = content.substring(0, 1997) + '...';
  }

  const body = JSON.stringify({ content });
  
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'discord.com',
      port: 443,
      path: `/api/v10/channels/${channelId}/messages`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bot ${DISCORD_TOKEN}`,
        'Content-Length': Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
        } else {
          console.error(`[SEND] Error ${res.statusCode}: ${data.substring(0, 200)}`);
          reject(new Error(`Send failed: ${res.statusCode}`));
        }
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// Start
console.log('[START] Starting AIS Discord Bot...');
connectDiscord();
