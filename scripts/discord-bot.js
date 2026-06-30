/**
 * Discord Bot Integration for School Agent
 * 
 * Features:
 * - Responds to school-related questions
 * - Posts announcements from master agent
 * - Requires DISCORD_TOKEN environment variable
 * 
 * Setup:
 * 1. Create bot at https://discord.com/developers/applications
 * 2. Enable MESSAGE CONTENT INTENT
 * 3. Invite bot with: https://discord.com/oauth2/authorize?client_id=BOT_ID&permissions=274877991936&scope=bot
 * 
 * Usage:
 *   DISCORD_TOKEN=xxx node discord-bot.js
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

// Config
const DISCORD_TOKEN = process.env.DISCORD_TOKEN || '';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const SCHOOL_DATA_FILE = path.join(DATA_DIR, 'school-data.json');
const GUIDELINES_FILE = path.join(DATA_DIR, 'guidelines.json');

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

// Send message to a channel
async function sendMessage(channelId, content) {
  const result = await discordRequest(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: { content }
  });
  
  if (result.status !== 200 && result.status !== 201) {
    throw new Error(`Failed to send message: ${JSON.stringify(result.data)}`);
  }
  
  return result.data;
}

// Send rich embed
async function sendEmbed(channelId, embed) {
  const result = await discordRequest(`/channels/${channelId}/messages`, {
    method: 'POST',
    body: { embeds: [embed] }
  });
  
  if (result.status !== 200 && result.status !== 201) {
    throw new Error(`Failed to send embed: ${JSON.stringify(result.data)}`);
  }
  
  return result.data;
}

// Handle incoming messages
async function handleMessage(message) {
  // Ignore bot messages
  if (message.author?.bot) return null;
  
  const content = (message.content || '').toLowerCase().trim();
  const channelId = message.channel_id;
  
  // Command handlers
  if (content === '!announcements' || content === '!announce') {
    const data = loadJSON(SCHOOL_DATA_FILE, { announcements: [] });
    const latest = data.announcements.slice(0, 3);
    
    if (latest.length === 0) {
      return sendMessage(channelId, '📢 No announcements yet. Check back later!');
    }
    
    let text = '📢 **Latest Announcements:**\n\n';
    for (const a of latest) {
      const title = a.title || a.content || 'Announcement';
      const date = a.date ? new Date(a.date).toLocaleDateString() : '';
      text += `• **${title}** ${date ? `(${date})` : ''}\n`;
      if (a.content && a.title) text += `  ${a.content.substring(0, 200)}\n`;
      text += '\n';
    }
    
    return sendMessage(channelId, text);
  }
  
  if (content === '!events' || content === '!calendar') {
    const data = loadJSON(SCHOOL_DATA_FILE, { calendar: [] });
    const upcoming = data.calendar.slice(0, 5);
    
    if (upcoming.length === 0) {
      return sendMessage(channelId, '📅 No upcoming events listed.');
    }
    
    let text = '📅 **Upcoming Events:**\n\n';
    for (const e of upcoming) {
      const date = e.date ? new Date(e.date).toLocaleDateString() : 'TBD';
      text += `• **${e.title || e.content || 'Event'}** — ${date}\n`;
    }
    
    return sendMessage(channelId, text);
  }
  
  if (content === '!news') {
    const data = loadJSON(SCHOOL_DATA_FILE, { news: [] });
    const articles = data.news.slice(0, 3);
    
    if (articles.length === 0) {
      return sendMessage(channelId, '📰 No news articles yet.');
    }
    
    let text = '📰 **Latest News:**\n\n';
    for (const n of articles) {
      const title = n.title || 'News';
      const url = n.url ? `\n${n.url}` : '';
      text += `• **${title}**${url}\n`;
    }
    
    return sendMessage(channelId, text);
  }
  
  if (content === '!help' || content === '!commands') {
    return sendMessage(channelId, 
      '🤖 **AIS School Bot Commands:**\n\n' +
      '`!announcements` — Latest school announcements\n' +
      '`!events` — Upcoming calendar events\n' +
      '`!news` — Latest news articles\n' +
      '`!status` — Bot status\n' +
      '`!help` — This message\n\n' +
      'Data is updated weekly from AIS websites.'
    );
  }
  
  if (content === '!status') {
    const data = loadJSON(SCHOOL_DATA_FILE, {});
    const hasData = data.lastUpdated ? 'Yes' : 'No';
    const updated = data.lastUpdated ? new Date(data.lastUpdated).toLocaleString() : 'Never';
    
    return sendMessage(channelId,
      `📊 **Bot Status:**\n\n` +
      `• Data loaded: ${hasData}\n` +
      `• Last updated: ${updated}\n` +
      `• Announcements: ${(data.announcements || []).length}\n` +
      `• Events: ${(data.calendar || []).length}\n` +
      `• News: ${(data.news || []).length}`
    );
  }
  
  // @mention responses
  if (message.mentions?.some(m => m.bot)) {
    return sendMessage(channelId,
      'Hi! I\'m the AIS School Bot. Try these commands:\n' +
      '`!announcements` `!events` `!news` `!help`'
    );
  }
  
  return null;
}

// Webhook receiver (for master agent to push data)
function createWebhookServer(port = 3000) {
  const http = require('http');
  
  const server = http.createServer((req, res) => {
    // Health check
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'discord-webhook' }));
      return;
    }
    
    // Push endpoint
    if (req.method === 'POST' && req.url === '/push') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', async () => {
        try {
          const data = JSON.parse(body);
          
          // Save data locally
          if (data.data) {
            fs.writeFileSync(SCHOOL_DATA_FILE, JSON.stringify(data.data, null, 2));
          }
          if (data.guidelines) {
            fs.writeFileSync(GUIDELINES_FILE, JSON.stringify(data.guidelines, null, 2));
          }
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 'ok' }));
          console.log(`Data pushed and saved at ${new Date().toISOString()}`);
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }
    
    res.writeHead(404);
    res.end();
  });
  
  server.listen(port, '0.0.0.0', () => {
    console.log(`Webhook server listening on port ${port}`);
  });
  
  return server;
}

// Start the bot
async function startBot() {
  if (!DISCORD_TOKEN) {
    console.error('Error: DISCORD_TOKEN environment variable not set');
    console.log('Set it with: DISCORD_TOKEN=your_token node discord-bot.js');
    process.exit(1);
  }
  
  console.log('Starting Discord bot...');
  
  // Get gateway URL
  const gatewayInfo = await discordRequest('/gateway');
  if (!gatewayInfo.data?.url) {
    console.error('Failed to get gateway URL:', gatewayInfo.data);
    process.exit(1);
  }
  
  const wsUrl = `${gatewayInfo.data.url}/?v=10&encoding=json`;
  console.log(`Gateway: ${wsUrl}`);
  
  // Use WebSocket via native module
  const WebSocket = require('ws');
  const ws = new WebSocket(wsUrl);
  
  let heartbeatInterval;
  let sequenceNumber = null;
  let sessionId = null;
  
  ws.on('open', () => {
    console.log('Connected to Discord gateway');
  });
  
  ws.on('message', async (raw) => {
    const payload = JSON.parse(raw);
    
    // Update sequence number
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
          intents: 33281, // GUILDS(1) + GUILD_MESSAGES(512) + MESSAGE_CONTENT(32768)
          properties: {
            os: 'linux',
            browser: 'school-agent',
            device: 'school-agent'
          }
        }
      }));
    }
    
    // Dispatch (event)
    if (payload.op === 0) {
      const { t: eventType, d: eventData } = payload;
      
      if (eventType === 'READY') {
        sessionId = eventData.session_id;
        console.log(`Logged in as ${eventData.user.username}#${eventData.user.discriminator}`);
        console.log(`Bot ID: ${eventData.user.id}`);
      }
      
      if (eventType === 'MESSAGE_CREATE') {
        console.log(`[MESSAGE] From: ${eventData.author?.username} | Content: "${eventData.content}"`);
        try {
          await handleMessage(eventData);
        } catch (e) {
          console.error('Error handling message:', e);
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

// Broadcast announcement to a channel
async function broadcastAnnouncement(channelId, message) {
  const embed = {
    title: '📢 New School Announcement',
    description: message,
    color: 0x2ECC71, // Green
    timestamp: new Date().toISOString()
  };
  
  return sendEmbed(channelId, embed);
}

// CLI
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];
  
  // Check if running webhook server mode
  if (command === 'webhook') {
    const port = parseInt(args[1]) || 3000;
    console.log('Starting Discord webhook server...');
    createWebhookServer(port);
    return;
  }
  
  // Check if sending a test message
  if (command === 'send') {
    const channelId = args[1];
    const message = args.slice(2).join(' ');
    if (!channelId || !message) {
      console.log('Usage: node discord-bot.js send <channel-id> <message>');
      process.exit(1);
    }
    sendMessage(channelId, message).then(() => {
      console.log('Message sent!');
      process.exit(0);
    }).catch(e => {
      console.error('Failed:', e.message);
      process.exit(1);
    });
    return;
  }
  
  // Start bot
  startBot();
}

module.exports = {
  sendMessage,
  sendEmbed,
  broadcastAnnouncement,
  createWebhookServer,
  startBot
};
