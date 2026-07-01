import ultraciteOxfmt from "ultracite/oxfmt";
import ultraciteOxlintAstro from "ultracite/oxlint/astro";
import ultraciteOxlintCore from "ultracite/oxlint/core";
import ultraciteOxlintReact from "ultracite/oxlint/react";
import ultraciteOxlintTanstack from "ultracite/oxlint/tanstack";
import { defineConfig } from "vite-plus";

import { testLint } from "./tools/vite-plus/check";

export default defineConfig({
  fmt: {
    ...ultraciteOxfmt,
  },
  lint: {
    extends: [
      ultraciteOxlintCore,
      ultraciteOxlintReact,
      ultraciteOxlintTanstack,
      ultraciteOxlintAstro,
      testLint,
    ],
    options: { typeAware: true, typeCheck: true },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "eslint/sort-keys": "off",
      "eslint/func-style": "off",
    },
    ignorePatterns: ultraciteOxlintCore.ignorePatterns ?? [],
  },
  run: {
    cache: true,
  },
});
