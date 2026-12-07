#!/bin/bash
# Certbot deploy hook: hands a new certificate to the app and restarts it.
# Certbot runs it as root after the first issuance and after every renewal (not on the no-op checks).
# Register it once with `--deploy-hook` when requesting the certificate (see README.md);
# certbot stores it in the renewal config, so `certbot renew` runs it too.
set -e

APP_USER=pi
CERTIFICATE_DIR=/home/$APP_USER/apps/certificates
# keep in step with the Node.js path in Makefile and pm2.config.js
NODE_BIN=/home/$APP_USER/.nvm/versions/node/v22.22.2/bin

# The app runs as $APP_USER, who cannot read /etc/letsencrypt, so it reads copies.
# certbot sets RENEWED_LINEAGE to the live folder of the certificate, e.g. /etc/letsencrypt/live/<domain>.
install -d -o "$APP_USER" -g "$APP_USER" -m 700 "$CERTIFICATE_DIR"
install -o "$APP_USER" -g "$APP_USER" -m 600 \
  "$RENEWED_LINEAGE/fullchain.pem" "$RENEWED_LINEAGE/privkey.pem" "$CERTIFICATE_DIR/"

# The app reads the certificate only at startup
sudo -u "$APP_USER" -H env "PATH=$NODE_BIN:$PATH" pm2 restart car-repair
