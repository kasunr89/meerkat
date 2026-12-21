#!/bin/sh
# Passes what Claude Code gives on stdin to the Meerkat app. It always succeeds.
# Usage: hook.sh [seconds]    sends an event, waiting 2 seconds unless told, and prints nothing
#        hook.sh permission   waits for the user, and prints their decision if they make one
# Printing nothing leaves Claude to behave as it would without Meerkat.
socket="${MEERKAT_SOCKET:-$HOME/.meerkat/meerkat.sock}"

# -q must be first: it stops a ~/.curlrc from changing the request.
send() {
  /usr/bin/curl -q --silent --fail --unix-socket "$socket" \
    -H 'Content-Type: application/json' -H 'Expect:' --data-binary @- "$@"
}

if [ "$1" = permission ]; then
  # In the background so that, if Claude stops this script, curl can be stopped too.
  # That closes the connection, and the app drops the request.
  /usr/bin/curl -q --silent --fail --unix-socket "$socket" --max-time 310 \
    -H 'Content-Type: application/json' -H 'Expect:' --data-binary @- http://meerkat/permission <&0 2>/dev/null &
  curl_pid=$!
  trap 'kill "$curl_pid" 2>/dev/null; exit 0' TERM INT HUP
  wait "$curl_pid"
else
  send --max-time "${1:-2}" http://meerkat/event >/dev/null 2>&1
fi

# Read anything curl left, so Claude can finish writing.
cat >/dev/null 2>&1
exit 0
