#!/bin/sh
# Prepares the data folder, which holds everything of the app that deployments and reverts do not swap:
# .env, the database and the log (see "Data folder" in README.md).
# Up to December 2026 the .env and the database were in the app folder and the log in ~/apps/logs/car-repair.
# This moves them once and leaves an existing data folder alone. The app must be stopped.
set -e

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
APP_DIR="$HOME/apps/car-repair"
DATA_DIR="$HOME/apps/data/car-repair"
DATABASE="$DATA_DIR/production.db"
LOG_FILE="$DATA_DIR/logs/app.log"
OLD_LOG_FILE="$HOME/apps/logs/car-repair/app.log"

mkdir -p "$DATA_DIR/logs"

if [ ! -e "$DATABASE" ] && [ -f "$APP_DIR/.env" ]; then
  old_database=$(cd "$APP_DIR" && node "$SCRIPT_DIR/database.js" install-path)
  # SQLite needs the journal of an interrupted write next to its database
  if [ -e "$old_database-journal" ]; then mv "$old_database-journal" "$DATABASE-journal"; fi
  mv "$old_database" "$DATABASE"
fi
# other copies of the database, which every deployment used to carry over
for file in "$APP_DIR"/*.db; do
  if [ -e "$file" ] && [ ! -e "$DATA_DIR/$(basename "$file")" ]; then mv "$file" "$DATA_DIR/"; fi
done
if [ ! -e "$DATA_DIR/.env" ] && [ -f "$APP_DIR/.env" ]; then
  mv "$APP_DIR/.env" "$DATA_DIR/.env"
fi

for file in "$DATA_DIR/.env" "$DATABASE"; do
  if [ ! -f "$file" ]; then
    echo "$file is missing" >&2
    exit 1
  fi
done

# fail2ban counts all old failures again when the log is replaced, partly shortened or read from another path
# (see "fail2ban" in README.md). So the old log becomes the rotated log, which fail2ban does not watch,
# and this never changes the content of an existing log.
if [ -f "$OLD_LOG_FILE" ] && [ ! -e "$LOG_FILE.1" ]; then
  { cat "$OLD_LOG_FILE.1" 2>/dev/null || true; cat "$OLD_LOG_FILE"; } > "$LOG_FILE.1.tmp"
  mv "$LOG_FILE.1.tmp" "$LOG_FILE.1"
fi
touch "$LOG_FILE"
