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
      // Both test() and Effect's it.effect() are intentional test entry points.
      "vitest/consistent-test-it": "off",
      "vitest/no-standalone-expect": [
        "error",
        {
          additionalTestBlockFunctions: [
            "it.effect",
            "it.live",
            "it.effect.each",
            "it.live.each",
          ],
        },
      ],
      // Workflow tests need their scenario assertions, not an arbitrary assertion quota.
      "vitest/max-expects": "off",
      // Preserve strict boolean checks rather than accepting unrelated truthy/falsy values.
      "vitest/prefer-to-be-truthy": "off",
      "vitest/prefer-to-be-falsy": "off",
    },
  })),
} satisfies OxlintConfig;

export const reactLint = {
  plugins: ultraciteOxlintReact.plugins ?? [],
  rules: {
    ...ultraciteOxlintReact.rules,
    // The compiler skips Effect generators; that limitation is not a code error.
    "react/todo": "off",
    "react/jsx-boolean-value": ["error", "always"],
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
