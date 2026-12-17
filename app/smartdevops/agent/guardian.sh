#!/usr/bin/env bash
# Upload next to guardian.js, then:  bash guardian.sh          (start, or restart after uploading a new guardian.js)
#                                    bash guardian.sh stop | status | logs | key
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

command -v node >/dev/null || { echo "Node is not installed."; exit 1; }
command -v pm2 >/dev/null || npm install -g pm2

case "${1:-start}" in
  start)
    pm2 delete guardian >/dev/null 2>&1 || true
    pm2 start guardian.js --name guardian
    pm2 save
    pm2 startup >/dev/null 2>&1 || true   # start again after a reboot
    sleep 2
    if curl -fsS "http://127.0.0.1:8765/?key=$(cat guardian.key)" >/dev/null; then
      echo "Guardian is running. Key: $(cat guardian.key)"
    else
      echo "Guardian did not answer. Check: bash guardian.sh logs"
      exit 1
    fi
    ;;
  stop)   pm2 stop guardian && pm2 save ;;
  status) pm2 describe guardian ;;
  logs)   pm2 logs guardian --lines 30 --nostream ;;
  key)    cat guardian.key; echo ;;
  *)      echo "Use: bash guardian.sh [start|stop|status|logs|key]"; exit 1 ;;
esac
