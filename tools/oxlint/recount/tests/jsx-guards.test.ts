import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vite-plus/test";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

// Exercise the real Oxlint parser and plugin registration, including parentheses.
describe("prefer-nullish-jsx-guard", () => {
  test("enforces nullish JSX guards without changing other undefined checks", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "recount-jsx-guards-"));

    try {
      writeFileSync(
        path.join(directory, "package.json"),
        JSON.stringify({ name: "lint-fixture", private: true, type: "module" })
      );
      const config = path.join(directory, "vite.config.mjs");
      writeFileSync(
        config,
        `export default ${JSON.stringify({
          lint: {
            categories: { correctness: "off" },
            jsPlugins: [{ name: "recount", specifier: pluginPath }],
            rules: { "recount/prefer-nullish-jsx-guard": "error" },
          },
        })}`
      );
      const valid = path.join(directory, "valid.tsx");
      writeFileSync(
        valid,
        `
      const page = <section>
        {description != null && <p>{description}</p>}
        {count != null && <span>{count}</span>}
        {enabled && <Panel />}
      </section>;
      const fallback = value !== undefined ? value : defaultValue;
      const configured = key !== undefined && key.length > 0;
      const panel = <Panel disabled={value !== undefined}
        onClick={() => value !== undefined && save(value)} />;
    `
      );
      const invalid = path.join(directory, "invalid.tsx");
      writeFileSync(
        invalid,
        `
      const page = <section>
        {description !== undefined && (<p>{description}</p>)}
        {icon !== null && <Icon />}
        {undefined !== icon && <Icon />}
        {null !== icon && <Icon />}
        {icon != undefined && <Icon />}
        {icon !== undefined && icon !== null && <Icon />}
        {description !== undefined && <>{description}</>}
      </section>;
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
        bad.stdout.match(/recount\(prefer-nullish-jsx-guard\)/gu)
      ).toHaveLength(8);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 20_000);
});
