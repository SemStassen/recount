import { fmtConfig } from "@tools/oxfmt";
import { lintConfig } from "@tools/oxlint";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: fmtConfig,
  lint: lintConfig,
  run: {
    cache: {
      scripts: false,
      tasks: true,
    },
  },
});
