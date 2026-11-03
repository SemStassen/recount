#!/usr/bin/env bash
# Prepares Claude Code cloud sessions so `vp check` and `vp run ready` work.
# Cloud containers start without node_modules or a global `vp`. Local machines
# already have both, so this script runs only remotely.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR"

# The image's Bun can be newer than the pinned one and then installs a second drizzle-orm.
bun_version=$(node -p 'require("./package.json").devEngines.packageManager.version')
if [ "$(bun --version)" != "$bun_version" ]; then
  npm install --global --force "bun@$bun_version" >/dev/null
fi

# The runtime-server tests start PostgreSQL in Docker.
if ! docker info >/dev/null 2>&1; then
  nohup dockerd >/tmp/dockerd.log 2>&1 &
fi

# Also runs `prepare`: lefthook hooks and the effect-tsgo compiler patch.
bun install --frozen-lockfile

if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PATH=\"$CLAUDE_PROJECT_DIR/node_modules/.bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"
fi
