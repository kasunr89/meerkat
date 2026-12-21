#!/bin/sh
# Passes the event that Claude Code gives on stdin to the Meerkat app.
# It prints nothing and always succeeds, so it can never change what Claude does.
# Usage: hook.sh [seconds to wait, 2 if not given]
socket="${MEERKAT_SOCKET:-$HOME/.meerkat/meerkat.sock}"

# -q must be first: it stops a ~/.curlrc from changing the request.
/usr/bin/curl -q --silent --max-time "${1:-2}" --unix-socket "$socket" \
  -H 'Content-Type: application/json' -H 'Expect:' \
  --data-binary @- http://meerkat/event >/dev/null 2>&1

# Read anything curl left, so Claude can finish writing.
cat >/dev/null 2>&1
exit 0
