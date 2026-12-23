#!/bin/sh
# Creates the log of the app (see pm2.config.js), which fail2ban watches, if it does not exist yet.
# fail2ban counts all old failures again when the file is replaced or partly shortened (see "fail2ban" in README.md),
# so this never changes the content of an existing log.
set -e

LOG_FILE="$HOME/apps/logs/car-repair/app.log"
# Up to December 2026 the log was in the app folder. Its history becomes the rotated log, which fail2ban does not watch.
OLD_LOG_FILE="$HOME/apps/car-repair/app.log"

mkdir -p "$(dirname "$LOG_FILE")"
if [ -f "$OLD_LOG_FILE" ] && [ ! -e "$LOG_FILE.1" ]; then
  cp -p "$OLD_LOG_FILE" "$LOG_FILE.1"
fi
touch "$LOG_FILE"
