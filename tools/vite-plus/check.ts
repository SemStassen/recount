import ultraciteOxlintVitest from "ultracite/oxlint/vitest";
import type { OxlintConfig } from "vite-plus/lint";

export const testLint = {
  ...ultraciteOxlintVitest,
  overrides: (ultraciteOxlintVitest.overrides ?? []).map((override) => ({
    ...override,
    rules: {
      ...override.rules,
      "vitest/prefer-importing-vitest-globals": "off",
    },
  })),
} satisfies OxlintConfig;
