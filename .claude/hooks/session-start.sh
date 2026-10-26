#!/usr/bin/env bash
# Prepares Claude Code cloud sessions so `vp check` and `vp run ready` work.
# Cloud containers start without node_modules or a global `vp`. Local machines
# already have both, so this script runs only remotely.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR"

# Also runs `prepare`: lefthook hooks and the effect-tsgo compiler patch.
bun install --frozen-lockfile

if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PATH=\"$CLAUDE_PROJECT_DIR/node_modules/.bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"
fi
