import ultraciteOxlintReact from "ultracite/oxlint/react";
import ultraciteOxlintVitest from "ultracite/oxlint/vitest";
import type { OxlintConfig, OxlintOverride } from "vite-plus/lint";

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

export const reactLint = {
  plugins: ultraciteOxlintReact.plugins ?? [],
  rules: {
    ...ultraciteOxlintReact.rules,
    "react/function-component-definition": [
      "error",
      {
        namedComponents: "function-declaration",
        unnamedComponents: "arrow-function",
      },
    ],
    "react/no-children-prop": "off",
  },
} satisfies Omit<OxlintOverride, "files">;
