import { defineConfig } from "vite-plus";

import { testTimeZone } from "../../tools/test-time-zone.ts";

export default defineConfig({
  test: { env: { TZ: testTimeZone } },
});
