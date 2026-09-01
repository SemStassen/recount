import interfaceViteConfig from "@recount/interface/vite.config.ts";
import { defineConfig, mergeConfig } from "vite-plus";

export default defineConfig(mergeConfig(interfaceViteConfig, { base: "./" }));
