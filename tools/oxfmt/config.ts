import ultraciteOxfmt from "ultracite/oxfmt";
import type { OxfmtConfig } from "vite-plus/fmt";

export const fmtConfig = {
  ...ultraciteOxfmt,
  ignorePatterns: [
    ...(ultraciteOxfmt.ignorePatterns ?? []),
    ".agent/**",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    ".continue/**",
    ".cursor/**",
    ".gemini/**",
    ".opencode/**",
    ".pi/**",
    ".roo/**",
    ".windsurf/**",
    "tools/oxlint/anti-slop/**",
    "apps/desktop/native/screenpipe/**",
    // Written by `bun run snapshot:surface`.
    "packages/protocol/tests/compatibility/v1-surface.json",
  ],
} satisfies OxfmtConfig;
