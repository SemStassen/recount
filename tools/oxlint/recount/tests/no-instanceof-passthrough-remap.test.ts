import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vite-plus/test";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

describe("no-instanceof-passthrough-remap", () => {
  test("rejects mapError callbacks that hand an error back after an instanceof check", () => {
    const directory = mkdtempSync(
      path.join(tmpdir(), "recount-no-instanceof-passthrough-remap-")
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
            rules: { "recount/no-instanceof-passthrough-remap": "error" },
          },
        })}`
      );
      const valid = path.join(directory, "valid.ts");
      writeFileSync(
        valid,
        `
        Effect.mapError((cause) => new ScreenpipeError({ cause }));
        Effect.mapError((cause) => (cause instanceof Error ? cause.message : String(cause)));
        Effect.catchTag(["HttpClientError", "SchemaError"], (cause) => Effect.fail(new ScreenpipeError({ cause })));
        Effect.catch((cause) => (cause instanceof AppError ? Effect.fail(cause) : Effect.die(cause)));
      `
      );
      const invalid = path.join(directory, "invalid.ts");
      writeFileSync(
        invalid,
        `
        Effect.mapError((cause) => cause instanceof ScreenpipeError ? cause : new ScreenpipeError({ cause }));
        Effect.mapError((error) => (error instanceof AppError ? (error) : new AppError({ reason: "failed" })));
        Stream.mapError((error) => { return error instanceof AppError ? error : new AppError({ error }); });
        Effect.mapError(function (error) {
          if (error instanceof AppError) {
            return error;
          }
          return new AppError({ error });
        });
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
      expect(
        bad.stdout.match(/recount\(no-instanceof-passthrough-remap\)/gu)
      ).toHaveLength(4);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 20_000);
});
