/**
 * Agent Lock-In Discord Bot
 * Completely isolated from personal Hermes — own bot, own DB, own AI identity
 */

const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder } = require('discord.js');

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID || '';
const BOT_NAME = process.env.BOT_NAME || 'Lock-In';

const { generateUsernameToken, encodePasswordToken, QUIZ, getQuizStage, buildProfileFromAnswers } = require('../quiz/quiz-engine');

const { createClient } = require('@libsql/client');
const tursoDb = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const userStates = new Map();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.DirectMessageReactions,
    GatewayIntentBits.DirectMessageTyping
  ]
});

async function handleDM(message) {
  const discordId = message.author.id;
  const content = message.content.trim();
  let state = userStates.get(discordId) || { step: 'idle' };
  userStates.set(discordId, state);

  if (state.step === 'idle') {
    if (content.toLowerCase() === '!start') return startQuiz(discordId, message);
    await message.reply({
      embeds: [new EmbedBuilder()
        .setColor('#6366F1')
        .setTitle(`🤖 ${BOT_NAME}`)
        .setDescription(`Hi! I'm **${BOT_NAME}** — your school learning companion.\n\nI build a **personal learning profile** so I can give you tailored study advice.\n\n📌 Type \`!start\` to begin`)]
    });
    return;
  }

  if (state.step === 'quiz') return handleQuizAnswer(discordId, content, message);

  if (state.step === 'complete') {
    if (content.toLowerCase() === '!retake') { userStates.delete(discordId); return startQuiz(discordId, message); }
    await message.reply('Your profile is ready! Type `!retake` to start over, or just ask me anything.');
  }
}

async function startQuiz(discordId, message) {
  const stage = getQuizStage('vark');
  userStates.set(discordId, { step: 'quiz', quizStage: 'vark', questionIndex: 0, answers: [] });
  await sendQuizQuestion(discordId, message, stage.questions[0]);
}

async function sendQuizQuestion(discordId, message, question) {
  const lines = [`**${question.question}**\n`];
  question.options.forEach(o => lines.push(`${o.label}. ${o.text}`));
  lines.push('\n*Reply with just the letter*');
  await message.reply(lines.join('\n'));
}

async function handleQuizAnswer(discordId, content, message) {
  const state = userStates.get(discordId);
  const stage = getQuizStage(state.quizStage);
  const question = stage.questions[state.questionIndex];
  const answer = question.options.find(o => o.label.toUpperCase() === content.toUpperCase());
  if (!answer) { await message.reply('Please reply A, B, C, D, or E.'); return; }

  state.answers.push(answer);
  state.questionIndex++;
  userStates.set(discordId, state);

  if (state.questionIndex < stage.questions.length) {
    await sendQuizQuestion(discordId, message, stage.questions[state.questionIndex]);
  } else {
    const nextStage = stage.next;
    if (nextStage === 'complete') return finishQuiz(discordId, message);
    const nextData = getQuizStage(nextStage);
    state.quizStage = nextStage;
    state.questionIndex = 0;
    await message.reply(`\n📚 **${nextData.name}**`);
    await sendQuizQuestion(discordId, message, nextData.questions[0]);
  }
}

async function finishQuiz(discordId, message) {
  const state = userStates.get(discordId);
  const profile = buildProfileFromAnswers(state.answers);
  const username = generateUsernameToken();
  const passwordToken = encodePasswordToken(profile);

  await tursoDb.execute({
    sql: `INSERT OR IGNORE INTO lockin_users (id, discord_id, created_at, is_active) VALUES (?, ?, ?, 1)`,
    args: [username, discordId, Date.now()]
  });
  await tursoDb.execute({
    sql: `INSERT OR REPLACE INTO learner_profiles (user_id, vark_primary, education_system, education_year, intelligence_primary, meta_cognition, study_mode, best_study_time, raw_quiz_data, quiz_completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [username, profile.vark_primary, profile.education_system, profile.education_year, profile.intelligence_primary, profile.meta_cognition, profile.study_mode, profile.best_study_time, JSON.stringify(state.answers), Date.now()]
  });

  const embed = new EmbedBuilder()
    .setColor('#10B981')
    .setTitle('✅ Profile Ready!')
    .setDescription(
      `**${BOT_NAME}** is now your personal study companion.\n\n` +
      `Your learning profile:\n` +
      `• **Username:** \`${username}\`\n` +
      `• **Learning Style:** ${getVarkName(profile.vark_primary)}\n` +
      `• **Education:** ${profile.education_system} Year ${profile.education_year}\n` +
      `• **Study Time:** ${profile.best_study_time}\n\n` +
      `🔐 Save these — you'll need them to log in.\n\n` +
      `Ask me anything and I'll tailor advice to your profile!`
    );
  await message.reply({ embeds: [embed] });

  state.step = 'complete';
  state.username = username;
  state.profile = profile;
  userStates.set(discordId, state);
}

function getVarkName(v) {
  return { V: 'Visual', A: 'Auditory', R: 'Read/Write', K: 'Kinesthetic' }[v] || v;
}

async function registerCommands() {
  const commands = [
    new SlashCommandBuilder().setName('profile').setDescription('View your learning profile').toJSON(),
    new SlashCommandBuilder().setName('start').setDescription('Start the quiz').toJSON(),
    new SlashCommandBuilder().setName('study').setDescription('Get a study suggestion').toJSON()
  ];
  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
  try {
    await rest.put(
      GUILD_ID ? Routes.applicationGuildCommands(client.user.id, GUILD_ID) : Routes.applicationCommands(client.user.id),
      { body: commands }
    );
  } catch (e) { console.error('Command reg failed:', e.message); }
}

client.on('ready', async () => {
  console.log(`[${BOT_NAME}] Logged in as ${client.user.tag}`);
  await registerCommands();
});

client.on('messageCreate', async (message) => {
  if (message.channel.type === 'DM' && !message.author.bot) await handleDM(message);
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const discordId = interaction.user.id;
  if (interaction.commandName === 'start') {
    await interaction.reply({ content: 'Check your DMs!', ephemeral: true });
    await handleDM({ author: { id: discordId }, content: '!start', reply: m => interaction.user.send(m) });
  } else if (interaction.commandName === 'profile') {
    const s = userStates.get(discordId);
    if (!s?.profile) { await interaction.reply({ content: 'No profile. Type `!start` in DMs.', ephemeral: true }); return; }
    const p = s.profile;
    await interaction.reply({ content: `📋 **Profile**\n${getVarkName(p.vark_primary)} | ${p.education_system} Yr${p.education_year} | ${p.best_study_time}`, ephemeral: true });
  } else if (interaction.commandName === 'study') {
    const s = userStates.get(discordId);
    if (!s?.profile) { await interaction.user.send('No profile yet — start with `!start`!'); return; }
    await interaction.user.send(buildStudyAdvice(s.profile));
    await interaction.reply({ content: 'Check your DMs!', ephemeral: true });
  }
});

function buildStudyAdvice(p) {
  const methods = {
    V: { m: 'Use diagrams, color-coded notes, mind maps, video tutorials.', r: 'Try YouTube visualizers, Anki image cards, Draw it out.' },
    A: { m: 'Record yourself explaining concepts, listen to lectures, discuss out loud.', r: 'Try podcasts, teach-back sessions, voice memos.' },
    R: { m: 'Rewrite notes in your own words, use textbooks, write summaries.', r: 'Try Cornell notes, spaced repetition, written flashcards.' },
    K: { m: 'Act it out, build models, use physical flashcards, move around.', r: 'Try labs, walk-while-studying, hands-on practice.' }
  };
  const { m, r } = methods[p.vark_primary] || methods['R'];
  return `📚 **Your Study Plan**\n\n**${getVarkName(p.vark_primary)} learner:** ${m}\n\n**Best time:** ${p.best_study_time}\n\n**Recommended:** ${r}\n\nWant a subject breakdown? Just ask!`;
}

const http = require('http');
const PORT = process.env.PORT || 3005;
http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ status: 'ok', bot: BOT_NAME })); }
  else { res.writeHead(404); res.end(); }
}).listen(PORT, () => console.log(`[${BOT_NAME}] Health on :${PORT}`));

if (!DISCORD_TOKEN) { console.error('DISCORD_TOKEN not set'); process.exit(1); }
client.login(DISCORD_TOKEN).catch(e => { console.error('Login failed:', e.message); process.exit(1); });
process.on('SIGTERM', () => { client.destroy(); process.exit(0); });