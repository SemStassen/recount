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

// Ultracite enables this nursery rule, but Oxlint 1.87 does not implement it.
const { "react/react-compiler": _reactCompilerRule, ...supportedReactRules } =
  ultraciteOxlintReact.rules ?? {};

export const reactLint = {
  plugins: ultraciteOxlintReact.plugins ?? [],
  rules: {
    ...supportedReactRules,
    "eslint/no-eq-null": "off",
    "eslint/eqeqeq": ["error", "always", { null: "ignore" }],
    "react/function-component-definition": [
      "error",
      {
        namedComponents: "function-declaration",
        unnamedComponents: "arrow-function",
      },
    ],
    "react/no-children-prop": "off",
    "react/no-unstable-nested-components": ["error", { allowAsProps: true }],
    // React does not consume event-handler promises. Async handlers still
    // handle their own success and failure paths.
    "typescript/no-misused-promises": [
      "error",
      { checksVoidReturn: { attributes: false } },
    ],
    "typescript/strict-void-return": "off",
  },
} satisfies Omit<OxlintOverride, "files">;
