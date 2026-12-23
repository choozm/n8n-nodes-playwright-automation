#!/bin/sh
set -e

if [ "${N8N_START_XVFB:-true}" != "false" ]; then
  if command -v Xvfb >/dev/null 2>&1; then
    export DISPLAY="${DISPLAY:-:99}"
    mkdir -p /tmp/.X11-unix
    Xvfb "$DISPLAY" -screen 0 1280x720x24 -nolisten tcp >/tmp/xvfb.log 2>&1 &
  else
    echo "Xvfb not found; headed Playwright sessions will fail." >&2
  fi
fi

exec /docker-entrypoint.sh "$@"
