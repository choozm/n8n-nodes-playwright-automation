#!/bin/sh
set -e

BAKED=/opt/n8n-nodes-playwright-automation
CUSTOM_DIR=/home/node/.n8n/custom/node_modules
DEST="$CUSTOM_DIR/n8n-nodes-playwright-automation"

if [ ! -d "$BAKED" ]; then
  echo "ERROR: custom node not found at $BAKED" >&2
  exit 1
fi

# /home/node/.n8n is normally a mounted volume, so anything baked there at build
# time is shadowed. Link the image's package into the data dir on each start so
# the node is always present and image upgrades propagate without a re-copy.
mkdir -p "$CUSTOM_DIR"
rm -rf "$DEST"
ln -s "$BAKED" "$DEST"

export N8N_CUSTOM_EXTENSIONS="$CUSTOM_DIR"

# Hand off to the stock n8n entrypoint (trusts /opt/custom-certificates, then
# execs `n8n`), passing any args through.
exec /docker-entrypoint.sh "$@"
