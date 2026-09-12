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
  },
  lint: {
    extends: [ultraciteOxlintCore, testLint],
    options: { typeAware: true, typeCheck: true },
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      "@stylexjs/eslint-plugin",
    ],
    rules: {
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
