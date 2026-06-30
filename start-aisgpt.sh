#!/bin/bash
export PATH="$HOME/local/node/bin:$PATH"
cd ~/school-agent-project
node scripts/discord-ai-bot.js >> data/bot.log 2>&1 &
echo $! > data/bot.pid
echo "AISGPT bot started with PID $(cat data/bot.pid)"
