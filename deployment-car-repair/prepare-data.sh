#!/bin/sh
# Checks the data folder, which holds everything of the app that deployments and reverts do not swap:
# .env, the database and the log (see "Data folder" in README.md).
set -e

DATA_DIR="$HOME/apps/data/car-repair"
DATABASE="$DATA_DIR/production.db"
LOG_FILE="$DATA_DIR/logs/app.log"

mkdir -p "$DATA_DIR/logs"

for file in "$DATA_DIR/.env" "$DATABASE"; do
  if [ ! -f "$file" ]; then
    echo "$file is missing" >&2
    exit 1
  fi
done

# pm2 writes the log and fail2ban only watches files that exist
touch "$LOG_FILE"
