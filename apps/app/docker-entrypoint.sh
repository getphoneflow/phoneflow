#!/bin/sh
names="
FRONTEND_URL
API_URL
IS_CLOUD
LIVEKIT_AGENT_NAME
PUBLIC_S3_URL
TURNSTILE_SITE_KEY
POSTHOG_PROJECT_TOKEN
POSTHOG_HOST
"

{
  echo "window.__ENV__ = {"
  for name in $names; do
    value=$(printenv "$name") && echo "  VITE_$name: \"$value\","
  done
  echo "}"
} > /srv/env.js

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
