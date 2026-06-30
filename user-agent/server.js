#!/usr/bin/env node
/**
 * AIS School User Agent — WhatsApp/Facebook message relay
 *
 * Receives messages from students via WhatsApp Business API + Facebook Messenger,
 * authenticates them against the school DB, and relays AI responses.
 *
 * Setup:
 *   WHATSAPP_TOKEN=your_meta_token WHATSAPP_PHONE_NUMBER_ID=your_number_id
 *   FACEBOOK_TOKEN=your_page_token
 *   MASTER_WS_URL=ws://localhost:3001
 *   node user-agent/server.js
 */

const express = require('express');
const crypto = require('crypto');
const { db } = require('../db/client');
const { validatePasscode, createSession, validateSession, revokeSession } = require('../auth');

// Load .env
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });

const APP = express();
APP.use(express.json());

// ─── Config ───────────────────────────────────────────────────────────
const WHATSAPP_TOKEN    = process.env.WHATSAPP_TOKEN    || '';
const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const FACEBOOK_TOKEN    = process.env.FACEBOOK_TOKEN    || '';
const VERIFY_TOKEN      = process.env.WEBHOOK_VERIFY_TOKEN || 'school-verify-token';
const PORT              = process.env.USER_AGENT_PORT    || 3002;

// ─── In-memory session store (per platform user ID) ───────────────────
const userSessions = new Map(); // platformUserId -> { token, user, expiresAt }

// ─── Auth helpers (mirrors discord-ai-bot.js) ─────────────────────────
async function checkAuth(platformUserId) {
  const session = userSessions.get(platformUserId);
  if (!session) return null;
  if (new Date(session.expiresAt) < new Date()) {
    userSessions.delete(platformUserId);
    return null;
  }
  const user = await validateSession(session.token);
  if (!user) { userSessions.delete(platformUserId); return null; }
  return user;
}

// ─── Simple AI response (no MiMo — forwards to master or returns static) ──
async function getAiResponse(userMessage, platformUserId, user) {
  // TODO: Connect to master agent via WebSocket for full MiMo AI
  // For now, return a guided welcome message
  const name = user?.display_name || 'there';
  return `Hi ${name}! 👋 I'm your AIS assistant.\n\n` +
    `I can help you with:\n` +
    `• School announcements\n` +
    `• Upcoming events\n` +
    `• Holiday schedules\n` +
    `• And more!\n\n` +
    `Just type your question and I'll help out.` +
    (user ? '' : '\n\nTip: Use !login to access full features.');
}

// ─── WhatsApp: Verify webhook ────────────────────────────────────────
APP.get('/webhook/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✓ WhatsApp webhook verified');
    res.status(200).send(challenge);
  } else {
    res.status(403).send('Forbidden');
  }
});

// ─── WhatsApp: Receive messages ──────────────────────────────────────
APP.post('/webhook/whatsapp', async (req, res) => {
  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    if (!value?.messages) {
      return res.status(200).send('OK (no messages)');
    }

    for (const msg of value.messages) {
      const from = msg.from; // WhatsApp number
      const body = msg.text?.body || '';

      console.log(`[WhatsApp] From ${from}: ${body}`);

      // Handle commands
      if (body.startsWith('!login')) {
        const passcode = body.replace('!login', '').trim();
        if (!passcode) {
          await sendWhatsAppText(from, 'Usage: !login <your-passcode>');
          continue;
        }
        const existing = await checkAuth(from);
        if (existing) {
          await sendWhatsAppText(from, `You're already logged in as ${existing.display_name}. Use !logout first.`);
          continue;
        }
        const result = await validatePasscode(passcode);
        if (!result.success) {
          await sendWhatsAppText(from, `❌ ${result.error}`);
          continue;
        }
        const { token, expiresAt } = await createSession(result.user.id, 'WhatsApp');
        userSessions.set(from, { token, user: result.user, expiresAt });
        const exp = new Date(expiresAt).toLocaleDateString();
        await sendWhatsAppText(from, `✅ Welcome ${result.user.display_name}!\nRole: ${result.user.role}\nSession valid until: ${exp}`);
        continue;
      }

      if (body.startsWith('!logout')) {
        const session = userSessions.get(from);
        if (session) {
          await revokeSession(session.token);
          userSessions.delete(from);
          await sendWhatsAppText(from, '✅ Logged out successfully.');
        } else {
          await sendWhatsAppText(from, "You're not logged in.");
        }
        continue;
      }

      if (body.startsWith('!whoami')) {
        const auth = await checkAuth(from);
        if (auth) {
          await sendWhatsAppText(from, `👤 ${auth.display_name}\nRole: ${auth.role}\nYear: ${auth.school_year || 'N/A'}`);
        } else {
          await sendWhatsAppText(from, "You're not logged in. Use !login <passcode>");
        }
        continue;
      }

      // Require login for chat
      const auth = await checkAuth(from);
      if (!auth) {
        await sendWhatsAppText(from, '🔒 Please log in first.\n\nUse !login <your-passcode> to get started.');
        continue;
      }

      // Echo AI response
      const response = await getAiResponse(body, from, auth);
      await sendWhatsAppText(from, response);
    }

    res.status(200).send('OK');
  } catch (err) {
    console.error('[WhatsApp] Error:', err.message);
    res.status(200).send('OK'); // Always ACK to Meta
  }
});

async function sendWhatsAppText(to, text) {
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_ID) {
    console.log(`[WhatsApp mock] To ${to}: ${text.substring(0, 50)}...`);
    return;
  }

  const url = `https://graph.facebook.com/v18.0/${WHATSAPP_PHONE_ID}/messages`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text }
    })
  });

  if (!resp.ok) {
    console.error('[WhatsApp] Send failed:', await resp.text());
  }
}

// ─── Facebook Messenger: Verify webhook ──────────────────────────────
APP.get('/webhook/facebook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('✓ Facebook webhook verified');
    res.status(200).send(challenge);
  } else {
    res.status(403).send('Forbidden');
  }
});

// ─── Facebook Messenger: Receive messages ───────────────────────────
APP.post('/webhook/facebook', async (req, res) => {
  try {
    const entry = req.body.entry?.[0];
    const messaging = entry?.messaging || [];
    for (const msg of messaging) {
      if (!msg?.message) continue;

      const senderId = msg.sender.id;
      const body = msg.message.text || '';

      console.log(`[Facebook] From ${senderId}: ${body}`);

      if (body.startsWith('!login')) {
        const passcode = body.replace('!login', '').trim();
        if (!passcode) {
          await sendFacebookText(senderId, 'Usage: !login <your-passcode>');
          continue;
        }
        const result = await validatePasscode(passcode);
        if (!result.success) {
          await sendFacebookText(senderId, `❌ ${result.error}`);
          continue;
        }
        const { token, expiresAt } = await createSession(result.user.id, 'Facebook');
        userSessions.set(senderId, { token, user: result.user, expiresAt });
        await sendFacebookText(senderId, `✅ Welcome ${result.user.display_name}! Session valid for 30 days.`);
        continue;
      }

      if (body.startsWith('!logout')) {
        const session = userSessions.get(senderId);
        if (session) {
          await revokeSession(session.token);
          userSessions.delete(senderId);
        }
        await sendFacebookText(senderId, '✅ Logged out.');
        continue;
      }

      const auth = await checkAuth(senderId);
      if (!auth) {
        await sendFacebookText(senderId, '🔒 Please log in first with !login <passcode>');
        continue;
      }

      const response = await getAiResponse(body, senderId, auth);
      await sendFacebookText(senderId, response);
    }
  } catch (err) {
    console.error('[Facebook] Error:', err.message);
    res.status(200).send('OK');
  }
});

async function sendFacebookText(senderId, text) {
  if (!FACEBOOK_TOKEN) {
    console.log(`[Facebook mock] To ${senderId}: ${text.substring(0, 50)}...`);
    return;
  }

  const url = `https://graph.facebook.com/v18.0/me/messages`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${FACEBOOK_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      recipient: { id: senderId },
      message: { text }
    })
  });

  if (!resp.ok) {
    console.error('[Facebook] Send failed:', await resp.text());
  }
}

// ─── Health check ────────────────────────────────────────────────────
APP.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    whatsapp: !!(WHATSAPP_TOKEN && WHATSAPP_PHONE_ID),
    facebook: !!FACEBOOK_TOKEN,
    activeSessions: userSessions.size,
    uptime: process.uptime()
  });
});

// ─── Start ────────────────────────────────────────────────────────────
APP.listen(PORT, () => {
  console.log(`\n🏠 AIS User Agent started on port ${PORT}`);
  console.log(`WhatsApp webhook:  /webhook/whatsapp`);
  console.log(`Facebook webhook:  /webhook/facebook`);
  console.log(`Health:            /health\n`);
});

process.on('SIGINT', () => {
  console.log('\nShutting down...');
  process.exit(0);
});