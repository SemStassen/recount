import { fmtConfig } from "@tools/oxfmt";
import { lintConfig } from "@tools/oxlint";
import { defineConfig } from "vite-plus";

import { testTimeZone } from "./tools/test-time-zone.ts";

export default defineConfig({
  test: { env: { TZ: testTimeZone } },
  fmt: fmtConfig,
  lint: lintConfig,
  run: {
    cache: {
      scripts: false,
      tasks: true,
    },
  },
});
