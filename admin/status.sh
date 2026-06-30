#!/bin/bash
# admin/status.sh — Show bot status

DATA_DIR="$HOME/school-agent-project/data"
PID_FILE="$DATA_DIR/bot.pid"
LOG_FILE="$DATA_DIR/bot.log"

echo "╔═══════════════════════════════════════╗"
echo "║      AIS School Agent — Status        ║"
echo "╚═══════════════════════════════════════╝"

# Bot process
if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if ps -p "$PID" > /dev/null 2>&1; then
    echo "  Bot:     ✅ Running (PID $PID)"
  else
    echo "  Bot:     ⚠ Stale PID file"
  fi
else
  echo "  Bot:     ❌ Not running"
fi

# Uptime
if [ -f "$PID_FILE" ] && ps -p "$(cat "$PID_FILE")" > /dev/null 2>&1; then
  PID=$(cat "$PID_FILE")
  START=$(ps -o lstart= -p "$PID" 2>/dev/null)
  if [ -n "$START" ]; then
    echo "  Started: $START"
  fi
fi

# Log tail
if [ -f "$LOG_FILE" ]; then
  LINES=$(wc -l < "$LOG_FILE")
  echo "  Log:     $LINES lines in bot.log"
  echo ""
  echo "── Last 5 log entries ────────────────"
  tail -5 "$LOG_FILE" | sed 's/^/  /'
else
  echo "  Log:     No log file"
fi

echo ""
echo "── Ports ───────────────────────────────"
netstat -an 2>/dev/null | grep -E '3000|3001|3002' | grep LISTEN | sed 's/^/  /'

echo ""
echo "── Usage ──────────────────────────────"
echo "  Start:   bash admin/start.sh"
echo "  Stop:    bash admin/stop.sh"
echo "  Logs:    tail -f data/bot.log"