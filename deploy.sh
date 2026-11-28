#!/usr/bin/env bash
# Deploys Ember on the server. Run from /opt/games/ember:  ./deploy.sh
# First-time server setup is in docs/deploy.md.
#
# Restarting ends every game in progress, so this first checks the server's
# status and asks before going ahead if anyone is playing.
#   ./deploy.sh --force   skips that question
set -euo pipefail
cd "$(dirname "$0")"

PORT="${EMBER_PORT:-3101}"
FORCE="${1:-}"

echo "==> Checking for games in progress"
STATUS="$(curl -fsS "http://127.0.0.1:${PORT}/ember/status" 2>/dev/null || true)"
if [ -n "$STATUS" ]; then
  MATCHES="$(echo "$STATUS" | sed -n 's/.*"matches":\([0-9]*\).*/\1/p')"
  ONLINE="$(echo "$STATUS" | sed -n 's/.*"online":\([0-9]*\).*/\1/p')"
  MATCHES="${MATCHES:-0}"
  ONLINE="${ONLINE:-0}"
  if [ "$MATCHES" -gt 0 ] && [ "$FORCE" != "--force" ]; then
    echo "!! ${MATCHES} game(s) in progress, ${ONLINE} player(s) connected. Deploying ends those games."
    ANSWER="n"
    if [ -t 0 ]; then
      read -r -p "Deploy anyway? [y/N] " ANSWER
    fi
    case "$ANSWER" in
      y|Y) ;;
      *)
        echo "Stopped. Nothing was changed. Try again later, or run: ./deploy.sh --force"
        exit 1
        ;;
    esac
  else
    echo "    No games in progress."
  fi
else
  echo "    The server isn't running (or is an older version without /status). Carrying on."
fi

echo "==> Pulling latest code"
git pull --ff-only

echo "==> Installing packages"
if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi

echo "==> Running tests"
npm test

echo "==> Building client and server"
npm run build

echo "==> Restarting the ember service"
sudo systemctl restart ember
sleep 2

if curl -fsS "http://127.0.0.1:${PORT}/ember/health" > /dev/null; then
  echo "==> Ember is running: https://games.socrates.guru/ember/"
else
  echo "!! Health check failed. See the log with: sudo journalctl -u ember -n 50"
  exit 1
fi
