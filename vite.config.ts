import ultraciteOxfmt from "ultracite/oxfmt";
import ultraciteOxlintAstro from "ultracite/oxlint/astro";
import ultraciteOxlintCore from "ultracite/oxlint/core";
import ultraciteOxlintTanstack from "ultracite/oxlint/tanstack";
import { defineConfig } from "vite-plus";
import type { OxlintOverride } from "vite-plus/lint";

import { reactLint, testLint } from "./tools/vite-plus/lint.ts";

const scopeOverrides = (
  scope: string,
  overrides: Array<OxlintOverride>
): Array<OxlintOverride> =>
  overrides.map((override) => ({
    ...override,
    files: override.files.map((file) => `${scope}/${file}`),
  }));

export default defineConfig({
  fmt: {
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
    ],
  },
  lint: {
    extends: [ultraciteOxlintCore, testLint],
    ignorePatterns: [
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
    ],
    options: { typeAware: true, typeCheck: true },
    jsPlugins: [
      { name: "recount", specifier: "./tools/oxlint/recount/index.ts" },
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" },
      {
        name: "anti-slop-effect",
        specifier: "./tools/oxlint/anti-slop/effect/index.ts",
      },
      "@stylexjs/eslint-plugin",
    ],
    rules: {
      // Callback-name heuristics misclassify Effect combinators such as tapError.
      "promise/prefer-await-to-callbacks": "off",
      "recount/boolean-naming": "warn",
      "recount/prefer-nullish-jsx-guard": "error",
      "@stylexjs/sort-keys": "error",
      "anti-slop-effect/no-manual-effect-error-tag": "error",
      "anti-slop-effect/no-manual-tag-comparison": "error",
      "anti-slop-effect/no-manual-tagged-construction": "error",
      "anti-slop-effect/no-service-constructor-imports": "error",
      "anti-slop-effect/prefer-effect-match": "error",
      "anti-slop/no-array-filter-map": "error",
      "anti-slop/no-chained-type-assertions": "error",
      "anti-slop/no-conditional-empty-object-spread": "error",
      "anti-slop/no-known-value-widening": "error",
      "anti-slop/no-module-mocking": "error",
      "anti-slop/no-object-parameters": "error",
      "anti-slop/no-reduce-accumulator-copy": "error",
      "anti-slop/no-reflect-apply": "error",
      "anti-slop/no-reflect-get": "error",
      "anti-slop/no-runtime-typeof": "error",
      "anti-slop/no-unknown-parameters": "error",
      "anti-slop/no-unknown-returns": "error",
      "anti-slop/no-unknown-type-aliases": "error",
      "anti-slop/no-unsafe-dictionary-type": "error",
      "anti-slop/no-widen-then-assert": "error",
      "anti-slop/require-readable-spacing": "error",
      "anti-slop/require-safety-comment-for-type-assertion": "error",
      "vite-plus/prefer-vite-plus-imports": "error",
      "eslint/func-names": [
        "error",
        "as-needed",
        {
          generators: "never",
        },
      ],
      "eslint/func-style": "off",
      "eslint/max-classes-per-file": "off",
      "eslint/no-inline-comments": "off",
      "eslint/no-use-before-define": "off",
      "eslint/sort-keys": "off",
      "import/extensions": [
        "error",
        "always",
        { ignorePackages: true, checkTypeImports: true },
      ],
      "oxc/no-accumulating-spread": "error",
      // Disabled because: Effect's Schema.TaggedError superclass is a factory, not an error throw.
      "unicorn/throw-new-error": "off",
      "typescript/array-type": ["error", { default: "generic" }],
      "typescript/no-deprecated": ["off"],
    },
    overrides: [
      {
        files: ["packages/interface/**", "packages/ui/**"],
        ...reactLint,
      },
      ...scopeOverrides(
        "packages/interface",
        ultraciteOxlintTanstack.overrides ?? []
      ),
      {
        files: ["apps/landing/**"],
        ...reactLint,
      },
      ...scopeOverrides("apps/landing", ultraciteOxlintAstro.overrides ?? []),
    ],
  },
  run: {
    cache: {
      scripts: false,
      tasks: true,
    },
  },
});
