/**
 * Discord AI Bot with Xiaomi MiMo Integration
 * 
 * Full conversational AI bot that:
 * - Responds to any message naturally (not just commands)
 * - Uses Xiaomi MiMo V2 Pro for intelligent responses
 * - Has school context (AIS announcements, events, etc.)
 * - Maintains conversation history per channel
 * 
 * Setup:
 *   MIMO_API_KEY=your_key MIMO_API_URL=your_endpoint node scripts/discord-ai-bot.js
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// Load .env file
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Auth module
const { validatePasscode, createSession, validateSession, revokeSession } = require('../auth');

// Notion integration
const { getContext: getNotionContext } = require('./notion-context');
const { sync: syncNotion } = require('./notion-sync');

// Quick Notion sync before each query (non-blocking, uses cache if fresh)
let lastSyncTime = 0;
const SYNC_COOLDOWN = 60 * 1000; // Sync at most once per minute

async function refreshNotion() {
  const now = Date.now();
  if (now - lastSyncTime < SYNC_COOLDOWN) {
    console.log('[Notion] Skipping sync (cache fresh)');
    return;
  }
  try {
    console.log('[Notion] Quick sync before query...');
    await syncNotion();
    lastSyncTime = now;
    console.log('[Notion] Sync complete');
  } catch (err) {
    console.error('[Notion] Sync failed, using cached data:', err.message);
  }
}

// Web search function for agentic tasks
async function webSearch(query) {
  return new Promise((resolve, reject) => {
    const encodedQuery = encodeURIComponent(query);
    const url = new URL(`https://www.google.com/search?q=${encodedQuery}`);
    
    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      timeout: 15000
    };
    
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        // Extract search results (titles and snippets)
        const results = [];
        // Simple regex to extract result titles and snippets
        const titleRegex = /<h3[^>]*>(.*?)<\/h3>/gi;
        const snippetRegex = /<span[^>]*class="[^"]*aCOpRe[^"]*"[^>]*>(.*?)<\/span>/gi;
        
        let match;
        while ((match = titleRegex.exec(data)) !== null && results.length < 5) {
          const title = match[1].replace(/<[^>]+>/g, '').trim();
          if (title && title.length > 10) {
            results.push({ title, snippet: '' });
          }
        }
        
        // Try to get snippets
        let snippetMatch;
        let i = 0;
        while ((snippetMatch = snippetRegex.exec(data)) !== null && i < results.length) {
          const snippet = snippetMatch[1].replace(/<[^>]+>/g, '').trim();
          if (snippet && results[i]) {
            results[i].snippet = snippet;
          }
          i++;
        }
        
        resolve(results.length > 0 ? results : [{ title: 'No results found', snippet: '' }]);
      });
    });
    
    req.on('error', (err) => {
      console.error('Web search error:', err.message);
      resolve([{ title: 'Search unavailable', snippet: err.message }]);
    });
    req.on('timeout', () => { req.destroy(); resolve([{ title: 'Search timeout', snippet: '' }]); });
    req.end();
  });
}

// Config
const DISCORD_TOKEN = process.env.DISCORD_TOKEN || '';
const MIMO_API_KEY = process.env.MIMO_API_KEY || '';
const MIMO_API_URL = process.env.MIMO_API_URL || 'https://token-plan-sgp.xiaomimimo.com/v1/chat/completions';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const SCHOOL_DATA_FILE = path.join(DATA_DIR, 'school-data.json');
const HIGHLIGHTS_FILE = path.join(DATA_DIR, 'school-highlights.json');

// Ensure data dir
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Conversation history (in-memory, per channel)
const conversationHistory = new Map();
const MAX_HISTORY = 10; // Keep last 10 messages per channel

// Auth sessions (in-memory, per Discord user ID)
const userSessions = new Map(); // userId -> { token, user, expiresAt }

// Check if user is authenticated
async function checkAuth(userId) {
  const session = userSessions.get(userId);
  if (!session) return null;
  if (new Date(session.expiresAt) < new Date()) {
    userSessions.delete(userId);
    return null;
  }
  // Verify with database
  const user = await validateSession(session.token);
  if (!user) {
    userSessions.delete(userId);
    return null;
  }
  return user;
}

function loadJSON(filepath, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(filepath, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

// Agentic task handler - looks up specific data based on user intent
function handleAgenticTask(message) {
  const data = loadJSON(SCHOOL_DATA_FILE, {});
  const msg = message.toLowerCase();
  
  // Holiday/Vacation lookup
  if (msg.match(/holiday|vacation|break|day off|no school|when (can|do) i (go|have)/)) {
    const holidays = data.holidays_2025_2026 || [];
    if (holidays.length > 0) {
      let response = '📅 **School Holidays 2025-2026:**\n\n';
      holidays.forEach(h => {
        response += `• **${h.name}** — ${h.date}\n`;
      });
      response += '\nCheck with the school for any updates!';
      return response;
    }
  }
  
  // Announcements lookup
  if (msg.match(/announcement|bulletin|news|update|important/)) {
    const announcements = (data.announcements || []).slice(0, 8);
    if (announcements.length > 0) {
      let response = '📢 **Recent Announcements:**\n\n';
      announcements.forEach(a => {
        response += `• **${a.title}**\n`;
        if (a.content) response += `  ${a.content.substring(0, 100)}\n`;
        if (a.url) response += `  🔗 ${a.url}\n`;
        response += '\n';
      });
      return response;
    }
  }
  
  // Events lookup
  if (msg.match(/event|happening|coming up|schedule|calendar/)) {
    const events = (data.events || []).slice(0, 8);
    if (events.length > 0) {
      let response = '📅 **Upcoming Events:**\n\n';
      events.forEach(e => {
        response += `• **${e.title}** — ${e.date || 'TBD'}\n`;
        if (e.description) response += `  ${e.description}\n`;
      });
      return response;
    }
  }
  
  // Contact/School info lookup
  if (msg.match(/contact|phone|address|location|where is|how to reach/)) {
    const school = data.school || {};
    return `📍 **${school.name || 'AIS'} Contact Info:**\n\n` +
           `• **Address:** ${school.address || 'Not available'}\n` +
           `• **Phone:** ${school.phone || 'Not available'}\n` +
           `• **Website:** ${school.website || 'Not available'}\n` +
           `\nOffice hours: Monday-Friday, 8:00 AM - 4:00 PM`;
  }
  
  // School info lookup
  if (msg.match(/tell me about (the )?school|what is ais|about ais|school info|school details/)) {
    const school = data.school || {};
    return `🏫 **${school.fullName || school.name || 'American International School'}**\n\n` +
           `• **Founded:** ${school.founded || '1986'}\n` +
           `• **Location:** ${school.location || 'Hong Kong'}\n` +
           `• **Ages:** ${school.ages || 'Pre-K to Grade 12'}\n` +
           `• **Mascot:** ${school.mascot || 'Eagles'}\n` +
           `• **Curriculum:** ${school.curriculum?.type || 'American'}\n` +
           `• **Calendar:** ${school.calendar?.type || '182 days, 3 trimesters'}\n\n` +
           `We're a close-knit community serving Hong Kong since ${school.founded || 1986}! 🦅`;
  }
  
  // Esports/Gaming club
  if (msg.match(/e.?sport|esport|gaming club|video game|robotics/)) {
    return '🎮 **Eagles Esports & Activities:**\n\n' +
           'AIS offers various extracurricular activities including:\n' +
           '• Athletics (basketball, soccer, swimming, etc.)\n' +
           '• Visual & Performing Arts\n' +
           '• Student Council\n' +
           '• Community Service\n' +
           '• Various clubs and organizations\n\n' +
           'For the latest on esports or gaming clubs, check with Student Activities office or visit eagles.ais.edu.hk';
  }
  
  // High school info
  if (msg.match(/high school|secondary|grades? 9|grades? 10|grades? 11|grades? 12/)) {
    const school = data.school || {};
    return '🎓 **AIS High School:**\n\n' +
           '• Grades 9-12 (Ages 14-18)\n' +
           '• American curriculum with college preparatory focus\n' +
           '• Students earn an American high school diploma\n' +
           '• College counseling and university preparation\n' +
           '• Wide range of AP courses and electives\n' +
           '• Athletics, arts, and extracurricular activities\n\n' +
           'For announcements specific to high school, check the school portal or weekly bulletins.';
  }
  
  // Highlights/HOS Headlines lookup - NOW WITH LIVE NOTION DATA
  if (msg.match(/highlight|headline|hos head|weekly news|school news|school update|what.*happened|this week|newsletter/)) {
    const cache = loadJSON(path.join(__dirname, '..', 'notion-cache.json'), { entries: [] });
    const hsHighlights = (cache.entries || []).filter(e => e.source === 'HS Highlights').slice(0, 5);
    if (hsHighlights.length > 0) {
      let response = '📰 **Recent AIS High School Highlights (from Notion):**\n\n';
      hsHighlights.forEach(h => {
        const date = h.date || 'Recent';
        response += `• **${h.title}** (${date})\n`;
        if (h.summary) response += `  ${h.summary.substring(0, 200)}\n`;
        if (h.archiveUrl) response += `  🔗 ${h.archiveUrl}\n`;
        response += '\n';
      });
      return response;
    }
    // Fallback to cached highlights
    const highlights = loadJSON(HIGHLIGHTS_FILE, []);
    if (highlights.length > 0) {
      const recent = highlights.slice(0, 5);
      let response = '📰 **Recent AIS Highlights:**\n\n';
      recent.forEach(h => {
        const date = h.date || 'Recent';
        response += `• **${h.title}** (${h.source}) - ${date}\n`;
      });
      return response;
    }
  }
  
  // HOS Headlines specifically - NOW WITH LIVE NOTION DATA
  if (msg.match(/hos headline|head of school/)) {
    const cache = loadJSON(path.join(__dirname, '..', 'notion-cache.json'), { entries: [] });
    const hosHighlights = (cache.entries || []).filter(e => e.source === 'HOS Headlines').slice(0, 5);
    if (hosHighlights.length > 0) {
      let response = '📋 **Recent Head of School Headlines (from Notion):**\n\n';
      hosHighlights.forEach(h => {
        response += `• **${h.title}**\n`;
        if (h.summary) response += `  ${h.summary.substring(0, 200)}\n`;
        if (h.archiveUrl) response += `  🔗 ${h.archiveUrl}\n`;
      });
      return response;
    }
  }
  
  // Announcements lookup - NOW WITH LIVE NOTION DATA
  if (msg.match(/announcement|bulletin|news|update|important/)) {
    const cache = loadJSON(path.join(__dirname, '..', 'notion-cache.json'), { entries: [] });
    const notionEntries = (cache.entries || []).slice(0, 8);
    if (notionEntries.length > 0) {
      let response = '📢 **Recent School Data from Notion:**\n\n';
      notionEntries.forEach(e => {
        response += `• **${e.title}** [${e.source}]\n`;
        if (e.date) response += `  📅 ${e.date}\n`;
        if (e.summary) response += `  ${e.summary.substring(0, 150)}\n`;
        if (e.archiveUrl) response += `  🔗 ${e.archiveUrl}\n`;
        response += '\n';
      });
      return response;
    }
  }
  
  // No agentic task detected - return null to use AI
  return null;
}

// Agentic web search handler - returns result or null if not a search query
async function handleWebSearch(cleanMessage) {
  const msg = cleanMessage.toLowerCase();
  
  // Detect web search intent
  const searchPatterns = [
    /search (for|online|google|web) /i,
    /what is|who is|when is|where is|how (do|to|does)/i,
    /tell me about/i,
    /look up/i,
    /find (out|information|info)/i,
    /explain/i,
    /define/i,
    /latest (news|info|information|updates)/i,
    /current/i,
    /weather/i,
    /stock price/i,
    /news about/i
  ];
  
  // Skip school-specific queries (handled by Notion)
  const schoolKeywords = ['school', 'ais', 'announcements', 'events', 'holiday', 'esport', 'high school', 'highlight', 'newsletter'];
  const isSchoolQuery = schoolKeywords.some(kw => msg.includes(kw));
  
  if (isSchoolQuery) return null;
  
  // Check if it matches search patterns
  const isSearchQuery = searchPatterns.some(pattern => pattern.test(msg));
  if (!isSearchQuery) return null;
  
  console.log(`[WEB-SEARCH] Searching for: "${cleanMessage}"`);
  
  try {
    const results = await webSearch(cleanMessage);
    
    if (results.length === 0) {
      return null; // Fall back to AI
    }
    
    let response = '🔍 **Search Results:**\n\n';
    results.slice(0, 5).forEach((r, i) => {
      response += `**${i + 1}. ${r.title}**\n`;
      if (r.snippet) response += `   ${r.snippet}\n`;
      response += '\n';
    });
    
    // Pass results to AI for better summary
    return response;
  } catch (err) {
    console.error('[WEB-SEARCH] Error:', err.message);
    return null; // Fall back to AI
  }
}

// Get school context for AI
function getSchoolContext() {
  const data = loadJSON(SCHOOL_DATA_FILE, {});
  const notionContext = getNotionContext();
  
  let context = `You are the AIS School Bot, a helpful assistant for the American International School (AIS) in Hong Kong.

Your role:
- Help students, parents, and staff with school-related questions
- Provide information about announcements, events, calendar, and news
- Be friendly, helpful, and conversational
- Respond naturally - you're having a conversation, not running commands

Current school data:
- Announcements: ${(data.announcements || []).slice(0, 5).map(a => a.title || a.content).join('; ') || 'None yet'}
- Upcoming events: ${(data.calendar || []).slice(0, 5).map(e => `${e.title || 'Event'} (${e.date || 'TBD'})`).join('; ') || 'None listed'}
- Last updated: ${data.lastUpdated || 'Never'}

${notionContext ? `
--- DETAILED SCHOOL DATA FROM NOTION DATABASE ---
${notionContext}
--- END NOTION DATA ---
IMPORTANT: The school data above is YOUR knowledge base. When students ask about:
- Newsletters (HS Highlights, HOS Headlines)
- Announcements, events, calendar items
- What happened recently at school

ANSWER DIRECTLY from this data. Do NOT tell them to 'check the newsletters' or 'visit the website' - YOU have the information. Summarize and explain what you know from the data above.
When providing archive links, format them as clickable links.
` : ''}

Guidelines:
- Always be helpful and encouraging
- If you don't know something, say so honestly
- For urgent matters, direct them to contact the school office
- Keep responses concise but friendly

You can answer questions like:
- "What are the upcoming events?"
- "Any new announcements?"
- "When is the next school holiday?"
- "How do I contact the school?"

Respond naturally to whatever the user asks.`;

  return context;
}

// Call MiMo API
async function callMiMo(messages) {
  return new Promise((resolve, reject) => {
    const url = new URL(MIMO_API_URL);
    const isHttps = url.protocol === 'https:';
    const protocol = isHttps ? https : http;
    
    const requestBody = JSON.stringify({
      model: 'mimo-v2.5',
      messages: messages,
      temperature: 0.7,
      max_tokens: 1000
    });
    
    const options = {
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${MIMO_API_KEY}`,
        'Content-Length': Buffer.byteLength(requestBody)
      },
      timeout: 30000
    };
    
    console.log(`[DEBUG] API Key length: ${MIMO_API_KEY.length}, starts: ${MIMO_API_KEY.substring(0, 10)}`);
    
    const req = protocol.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        console.log(`[DEBUG] API Response status: ${res.statusCode}`);
        console.log(`[DEBUG] API Response: ${data.substring(0, 300)}`);
        try {
          const parsed = JSON.parse(data);
          if (parsed.choices && parsed.choices[0]) {
            resolve(parsed.choices[0].message.content);
          } else if (parsed.error) {
            reject(new Error(parsed.error.message || 'API error'));
          } else {
            resolve(data); // Return raw if can't parse
          }
        } catch (e) {
          resolve(data); // Return raw on parse error
        }
      });
    });
    
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
    req.write(requestBody);
    req.end();
  });
}

// Handle incoming message with AI
async function handleAiMessage(channelId, userMessage, username) {
  const context = getSchoolContext();
  
  // Get or create conversation history for this channel
  if (!conversationHistory.has(channelId)) {
    conversationHistory.set(channelId, []);
  }
  const history = conversationHistory.get(channelId);
  
  // Build messages array
  const messages = [
    { role: 'system', content: context }
  ];
  
  // Add history
  for (const msg of history) {
    messages.push(msg);
  }
  
  // Add current user message
  messages.push({ role: 'user', content: userMessage });
  
  try {
    const response = await callMiMo(messages);
    
    // Update history
    history.push({ role: 'user', content: userMessage });
    history.push({ role: 'assistant', content: response });
    
    // Keep history manageable
    if (history.length > MAX_HISTORY * 2) {
      history.splice(0, 2); // Remove oldest pair
    }
    
    return response;
  } catch (error) {
    console.error('MiMo API error:', error.message);
    return "Sorry, I'm having trouble thinking right now. Try again in a moment!";
  }
}

// Discord API helpers
function discordRequest(endpoint, options = {}) {
  return new Promise((resolve, reject) => {
    const data = options.body ? JSON.stringify(options.body) : null;
    
    const reqOptions = {
      hostname: 'discord.com',
      path: `/api/v10${endpoint}`,
      method: options.method || 'GET',
      headers: {
        'Authorization': `Bot ${DISCORD_TOKEN}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };
    
    if (data) {
      reqOptions.headers['Content-Length'] = Buffer.byteLength(data);
    }
    
    const req = https.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function sendMessage(channelId, content) {
  const result = await discordRequest(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: { content }
  });
  return result.data;
}

// Typing indicator
async function sendTyping(channelId) {
  await discordRequest(`/channels/${channelId}/typing`, { method: 'POST' });
}

// Start the bot
async function startBot() {
  if (!DISCORD_TOKEN) {
    console.error('Error: DISCORD_TOKEN not set');
    process.exit(1);
  }
  
  if (!MIMO_API_KEY || !MIMO_API_URL) {
    console.log('⚠️  MIMO_API_KEY or MIMO_API_URL not set - will use fallback responses');
  }
  
  console.log('Starting AIS AI Discord Bot...');
  console.log(`MiMo API: ${MIMO_API_URL}`);
  
  // Initial Notion sync
  try {
    const NOTION_API_KEY = process.env.NOTION_API_KEY;
    if (NOTION_API_KEY) {
      console.log('Syncing Notion data on startup...');
      const { sync } = require('./notion-sync');
      await sync();
      console.log('✓ Notion data synced');
    } else {
      console.log('⚠️  NOTION_API_KEY not set - Notion integration disabled');
    }
  } catch (err) {
    console.error('Notion sync warning:', err.message);
  }
  
  // Periodic Notion sync every 30 minutes
  setInterval(async () => {
    try {
      const { sync } = require('./notion-sync');
      await sync();
      console.log('[Notion] Periodic sync completed');
    } catch (err) {
      console.error('[Notion] Periodic sync failed:', err.message);
    }
  }, 30 * 60 * 1000);
  
  const WebSocket = require('ws');
  
  const gatewayInfo = await discordRequest('/gateway');
  const wsUrl = `${gatewayInfo.data.url}/?v=10&encoding=json`;
  
  const ws = new WebSocket(wsUrl);
  let heartbeatInterval;
  let sequenceNumber = null;
  
  ws.on('open', () => {
    console.log('Connected to Discord gateway');
  });
  
  ws.on('message', async (raw) => {
    const payload = JSON.parse(raw);
    
    if (payload.s) sequenceNumber = payload.s;
    
    // Heartbeat
    if (payload.op === 10) {
      console.log(`Heartbeat interval: ${payload.d.heartbeat_interval}ms`);
      heartbeatInterval = setInterval(() => {
        ws.send(JSON.stringify({ op: 1, d: sequenceNumber }));
      }, payload.d.heartbeat_interval);
      
      // Identify
      ws.send(JSON.stringify({
        op: 2,
        d: {
          token: DISCORD_TOKEN,
          intents: 37377, // GUILDS + GUILD_MESSAGES + MESSAGE_CONTENT + DIRECT_MESSAGES
          properties: {
            os: 'linux',
            browser: 'school-agent',
            device: 'school-agent'
          }
        }
      }));
    }
    
    // Dispatch
    if (payload.op === 0) {
      const { t: eventType, d: eventData } = payload;
      
      // Debug: log all event types
      if (eventType !== 'PRESENCE_UPDATE' && eventType !== 'TYPING_START') {
        console.log(`[EVENT] ${eventType}`);
      }
      
      if (eventType === 'READY') {
        console.log(`✅ Logged in as ${eventData.user.username}#${eventData.user.discriminator}`);
        console.log(`Bot ID: ${eventData.user.id}`);
        console.log('Ready to chat!');
      }
      
      if (eventType === 'MESSAGE_CREATE') {
        const message = eventData;
        
        // Ignore bot messages and other bots
        if (message.author?.bot) return;
        
        // Ignore messages from other bots to prevent loops
        if (message.author?.id === eventData.user?.id) return;
        
        const content = message.content || '';
        const channelId = message.channel_id;
        const username = message.author?.username || 'User';
        
        console.log(`[${username}]: ${content}`);
        console.log(`  Channel: ${channelId}, Guild: ${message.guild_id || 'DM'}`);
        console.log(`  Mentions: ${JSON.stringify(message.mentions?.map(m => m.username))}`);
        
        // Always respond in the channel - be a helpful school assistant
        const shouldRespond = true; // Respond to all messages
        
        if (shouldRespond) {
          // Send typing indicator
          await sendTyping(channelId);
          
          // Handle commands
          // Handle commands
          if (content.startsWith('!help')) {
            await sendMessage(channelId, 
              '🤖 **AIS School Bot** — I can chat naturally about school stuff!\n\n' +
              'Just talk to me! Ask about:\n• Announcements\n• Events\n• Calendar\n• School info\n\n' +
              'Or use commands:\n' +
              '`!login <passcode>` — Log in with your passcode\n' +
              '`!logout` — Log out\n' +
              '`!whoami` — See your account info\n' +
              '`!announcements` — Latest announcements\n' +
              '`!events` — Upcoming events\n' +
              '`!status` — Bot status\n' +
              '`!sync` — Sync Notion data (admin only)'
            );
            return;
          }

          // Login command
          if (content.startsWith('!login')) {
            const passcode = content.replace('!login', '').trim();
            if (!passcode) {
              await sendMessage(channelId, 'Usage: `!login <your-passcode>`\nDon\'t have a passcode? Ask your administrator.');
              return;
            }
            
            // Check if already logged in
            const existingAuth = await checkAuth(message.author.id);
            if (existingAuth) {
              await sendMessage(channelId, `You're already logged in as **${existingAuth.display_name}** (${existingAuth.role}).\nUse \`!logout\` first to switch accounts.`);
              return;
            }
            
            // Validate passcode
            const result = await validatePasscode(passcode);
            if (!result.success) {
              await sendMessage(channelId, `❌ ${result.error}`);
              return;
            }
            
            // Create session
            const { token, expiresAt } = await createSession(result.user.id, 'Discord');
            userSessions.set(message.author.id, { token, user: result.user, expiresAt });
            
            const expiryDate = new Date(expiresAt).toLocaleDateString();
            await sendMessage(channelId, 
              `✅ Welcome **${result.user.display_name}**!\n` +
              `Role: ${result.user.role}\n` +
              `Session valid until: ${expiryDate}\n\n` +
              `You now have access to school features.`
            );
            return;
          }

          // Logout command
          if (content.startsWith('!logout')) {
            const session = userSessions.get(message.author.id);
            if (session) {
              await revokeSession(session.token);
              userSessions.delete(message.author.id);
              await sendMessage(channelId, '✅ Logged out successfully.');
            } else {
              await sendMessage(channelId, 'You\'re not logged in. Use `!login <passcode>` to log in.');
            }
            return;
          }

          // Whoami command
          if (content.startsWith('!whoami')) {
            const auth = await checkAuth(message.author.id);
            if (auth) {
              const lastLogin = auth.last_login ? new Date(auth.last_login).toLocaleString() : 'Never';
              await sendMessage(channelId,
                `👤 **Your Account**\n` +
                `• Name: ${auth.display_name}\n` +
                `• Role: ${auth.role}\n` +
                `• Year: ${auth.school_year || 'N/A'}\n` +
                `• Last login: ${lastLogin}`
              );
            } else {
              await sendMessage(channelId, 'You\'re not logged in.\nUse `!login <passcode>` to access school features.');
            }
            return;
          }
          
          if (content.startsWith('!announcements')) {
            // Require login for announcements
            const auth = await checkAuth(message.author.id);
            if (!auth) {
              await sendMessage(channelId, '🔒 Please log in first: `!login <your-passcode>`');
              return;
            }
            
            const data = loadJSON(SCHOOL_DATA_FILE, { announcements: [] });
            const latest = data.announcements.slice(0, 3);
            if (latest.length === 0) {
              await sendMessage(channelId, '📢 No announcements yet.');
            } else {
              let text = '📢 **Latest Announcements:**\n\n';
              for (const a of latest) {
                text += `• **${a.title || a.content || 'Announcement'}**\n`;
              }
              await sendMessage(channelId, text);
            }
            return;
          }
          
          if (content.startsWith('!events')) {
            const auth = await checkAuth(message.author.id);
            if (!auth) {
              await sendMessage(channelId, '🔒 Please log in first: `!login <your-passcode>`');
              return;
            }
            
            const data = loadJSON(SCHOOL_DATA_FILE, { calendar: [] });
            const events = data.calendar.slice(0, 5);
            if (events.length === 0) {
              await sendMessage(channelId, '📅 No upcoming events.');
            } else {
              let text = '📅 **Upcoming Events:**\n\n';
              for (const e of events) {
                text += `• **${e.title || 'Event'}** — ${e.date || 'TBD'}\n`;
              }
              await sendMessage(channelId, text);
            }
            return;
          }
          
          // Sync Notion data command
          if (content.startsWith('!sync')) {
            const syncAuth = await checkAuth(message.author.id);
            if (!syncAuth || syncAuth.role !== 'admin') {
              await sendMessage(channelId, '🔒 Admin only command.');
              return;
            }
            await sendTyping(channelId);
            try {
              const { sync } = require('./notion-sync');
              await sync();
              await sendMessage(channelId, '✅ Notion data synced! Bot context refreshed.');
            } catch (err) {
              await sendMessage(channelId, `❌ Sync failed: ${err.message}`);
            }
            return;
          }
          
          // AI chat for everything else - with agentic task detection
          // REQUIRE LOGIN for AI chat
          const chatAuth = await checkAuth(message.author.id);
          if (!chatAuth) {
            await sendMessage(channelId, '🔒 Please log in first to chat with the bot.\n\nUse `!login <your-passcode>` to get started.');
            return;
          }
          
          // Sync Notion before every query to get fresh data
          await refreshNotion();
          
          const cleanMessage = content.replace(/<@!?\d+>/g, '').trim(); // Remove mentions
          
          // Try agentic task first (Notion data)
          const agenticResponse = handleAgenticTask(cleanMessage);
          
          if (agenticResponse) {
            console.log(`[AGENTIC] Task detected for: "${cleanMessage.substring(0, 50)}..."`);
            await sendMessage(channelId, agenticResponse);
          } else {
            // Try web search for non-school queries
            const searchResponse = await handleWebSearch(cleanMessage);
            
            if (searchResponse) {
              console.log(`[WEB-SEARCH] Results for: "${cleanMessage.substring(0, 50)}..."`);
              await sendMessage(channelId, searchResponse);
            } else {
              // Fall back to AI chat
              console.log(`[AI] Chat for: "${cleanMessage.substring(0, 50)}..."`);
              const response = await handleAiMessage(channelId, cleanMessage, username);
              await sendMessage(channelId, response);
            }
          }
        }
      }
    }
    
    // Reconnect
    if (payload.op === 7) {
      console.log('Discord requests reconnect');
      ws.close();
      setTimeout(startBot, 5000);
    }
  });
  
  ws.on('close', (code, reason) => {
    console.log(`WebSocket closed: ${code} - ${reason}`);
    clearInterval(heartbeatInterval);
    setTimeout(startBot, 5000);
  });
  
  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
  });
}

// Error handlers
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

// Keep process alive
process.on('SIGINT', () => {
  console.log('Shutting down...');
  process.exit(0);
});

// Run
startBot().catch(err => {
  console.error('Failed to start bot:', err);
  process.exit(1);
});
