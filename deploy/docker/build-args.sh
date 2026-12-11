#!/bin/sh
# Print "KEY=value" build-arg lines for a variant, sourced from
# deploy/docker/versions.env (the single source of truth).
#
#   sh deploy/docker/build-args.sh playwright
#   sh deploy/docker/build-args.sh n8n-v2
#   sh deploy/docker/build-args.sh n8n-v3
#
# CI feeds the output straight into docker/build-push-action's build-args.
set -eu

variant="${1:-}"
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

if [ -z "$variant" ]; then
  echo "usage: $0 <playwright|n8n-v2|n8n-v3>" >&2
  exit 2
fi

# shellcheck disable=SC1091
. "$here/versions.env"

: "${PLAYWRIGHT_VERSION:?set in versions.env}"
: "${PLAYWRIGHT_BROWSERS:?set in versions.env}"

case "$variant" in
  playwright)
    : "${NODE_VERSION:?set in versions.env}"
    : "${N8N_VERSION_PLAYWRIGHT:?set in versions.env}"
    printf 'NODE_VERSION=%s\n' "$NODE_VERSION"
    printf 'N8N_VERSION=%s\n' "$N8N_VERSION_PLAYWRIGHT"
    printf 'PLAYWRIGHT_VERSION=%s\n' "$PLAYWRIGHT_VERSION"
    ;;
  n8n-v2)
    : "${N8N_VERSION_N8N_V2:?set in versions.env}"
    printf 'N8N_VERSION=%s\n' "$N8N_VERSION_N8N_V2"
    printf 'PLAYWRIGHT_VERSION=%s\n' "$PLAYWRIGHT_VERSION"
    printf 'PLAYWRIGHT_BROWSERS=%s\n' "$PLAYWRIGHT_BROWSERS"
    ;;
  n8n-v3)
    : "${N8N_VERSION_N8N_V3:?set in versions.env}"
    printf 'N8N_VERSION=%s\n' "$N8N_VERSION_N8N_V3"
    printf 'PLAYWRIGHT_VERSION=%s\n' "$PLAYWRIGHT_VERSION"
    printf 'PLAYWRIGHT_BROWSERS=%s\n' "$PLAYWRIGHT_BROWSERS"
    ;;
  *)
    echo "unknown variant: $variant (expected playwright|n8n-v2|n8n-v3)" >&2
    exit 2
    ;;
esac
