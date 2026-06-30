#!/bin/bash
# admin/start.sh — Start the AIS bot

cd "$HOME/school-agent-project"

# Set path for node
export PATH="$HOME/local/node/bin:$PATH"

# Load env
set -a
[ -f .env ] && source <(grep -v '^#' .env | grep -v '^$')
set +a

# Start discord-ai-bot.js
nohup node scripts/discord-ai-bot.js >> data/bot.log 2>&1 &
BOT_PID=$!

echo "$BOT_PID" > data/bot.pid
echo "✅ AIS bot started (PID $BOT_PID)"
echo "   Logs: data/bot.log"