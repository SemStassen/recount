import interfaceViteConfig, {
  sourceMapUploadPlugin,
} from "@recount/app-ui/vite.config.ts";
import { defineConfig, mergeConfig } from "vite-plus";

export default defineConfig(
  mergeConfig(interfaceViteConfig, {
    plugins: [sourceMapUploadPlugin({ releaseName: "recount-web" })],
  })
);
