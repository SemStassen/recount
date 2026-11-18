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
            "it.prop",
          ],
        },
      ],
      // Workflow tests need their scenario assertions, not an arbitrary assertion quota.
      "vitest/max-expects": "off",
      // Keep strict boolean checks. Do not accept unrelated truthy or falsy values.
      "vitest/prefer-to-be-truthy": "off",
      "vitest/prefer-to-be-falsy": "off",
    },
  })),
} satisfies OxlintConfig;

export const reactLint = {
  plugins: ultraciteOxlintReact.plugins ?? [],
  rules: {
    ...ultraciteOxlintReact.rules,
    // The React Compiler skips Effect generators. This limit is not a code error.
    "react/todo": "off",
    "react/jsx-boolean-value": ["error", "never"],
    "react/function-component-definition": [
      "error",
      {
        namedComponents: "function-declaration",
        unnamedComponents: "arrow-function",
      },
    ],
    "react/no-children-prop": "off",
    "react/forbid-component-props": "error",
    "react/no-array-index-key": "error",
    "react/no-unknown-property": "error",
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
