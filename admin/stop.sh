#!/bin/bash
# admin/stop.sh — Stop the AIS bot processes

DATA_DIR="$HOME/school-agent-project/data"
PID_FILE="$DATA_DIR/bot.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if ps -p "$PID" > /dev/null 2>&1; then
    kill "$PID"
    echo "✅ Bot stopped (PID $PID)"
  else
    echo "⚠ Bot not running (stale PID file)"
  fi
  rm -f "$PID_FILE"
else
  echo "⚠ No PID file found at $PID_FILE"
fi

# Also kill any stray node processes for this project
pkill -f "discord-ai-bot.js" 2>/dev/null && echo "✅ Killed stray discord-ai-bot.js" || echo "No stray processes"

exit 0