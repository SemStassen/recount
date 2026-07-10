import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      dev: {
        command: "vp dev",
        cache: false,
      },
    },
  },
});
