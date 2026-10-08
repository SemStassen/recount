import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vite-plus/test";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

describe("no-direct-env", () => {
  test("requires Effect Config for direct, computed, optional, and destructured env access", () => {
    const directory = mkdtempSync(
      path.join(tmpdir(), "recount-no-direct-env-")
    );

    try {
      writeFileSync(
        path.join(directory, "package.json"),
        JSON.stringify({
          name: "lint-fixture",
          private: true,
          type: "module",
        })
      );
      writeFileSync(
        path.join(directory, "vite.config.mjs"),
        `export default ${JSON.stringify({
          lint: {
            categories: { correctness: "off" },
            jsPlugins: [{ name: "recount", specifier: pluginPath }],
            rules: { "recount/no-direct-env": "error" },
          },
        })}`
      );
      const valid = path.join(directory, "valid.ts");
      writeFileSync(
        valid,
        `
        import { Config, ConfigProvider } from "effect";
        const key = Config.String("API_KEY");
        const provider = ConfigProvider.fromEnv();
        const mode = import.meta.url;
        const platform = process.platform;
        const value = settings.env;
        function local(process: { env: string }) { return process.env; }
        function localGlobal(globalThis: { process: { env: string } }) {
          return globalThis.process.env;
        }
      `
      );
      const invalid = path.join(directory, "invalid.ts");
      writeFileSync(
        invalid,
        `
        import nodeProcess from "node:process";
        import * as processModule from "process";
        import { env as environment } from "node:process";
        const a = process.env.API_KEY;
        const b = process["env"]["API_KEY"];
        const c = process?.env?.API_KEY;
        const d = (process).env;
        const e = import.meta.env.VITE_API_URL;
        const f = import.meta["env"];
        const g = globalThis.process.env;
        const h = nodeProcess.env;
        const i = processModule.env;
        const { env: nodeEnv } = process;
        const { ["env"]: viteEnv } = import.meta;
        ({ env: assignedEnv } = process);
        const { API_KEY } = process.env;
      `
      );

      const good = spawnSync("vp", ["lint", valid], {
        cwd: directory,
        encoding: "utf-8",
      });

      expect(good.error).toBeUndefined();
      expect(good.status).toBe(0);

      const bad = spawnSync("vp", ["lint", invalid, "--format", "json"], {
        cwd: directory,
        encoding: "utf-8",
      });

      expect(bad.error).toBeUndefined();
      expect(bad.status).toBe(1);
      expect(bad.stdout.match(/recount\(no-direct-env\)/gu)).toHaveLength(14);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 20_000);
});
