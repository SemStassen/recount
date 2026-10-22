import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

/**
 * Lints `valid` and `invalid` sources with only `recount/<rule>` enabled and
 * reports how often the rule fired in each, so a test states just the cases.
 */
export function lintWithRule(
  rule: string,
  sources: { readonly valid: string; readonly invalid: string }
) {
  const directory = mkdtempSync(path.join(tmpdir(), `recount-${rule}-`));

  try {
    writeFileSync(
      path.join(directory, "package.json"),
      JSON.stringify({ name: "lint-fixture", private: true, type: "module" })
    );
    writeFileSync(
      path.join(directory, "vite.config.mjs"),
      `export default ${JSON.stringify({
        lint: {
          categories: { correctness: "off" },
          jsPlugins: [{ name: "recount", specifier: pluginPath }],
          rules: { [`recount/${rule}`]: "error" },
        },
      })}`
    );

    const reportsIn = (name: "valid" | "invalid") => {
      const file = path.join(directory, `${name}.ts`);
      writeFileSync(file, sources[name]);

      const result = spawnSync("vp", ["lint", file, "--format", "json"], {
        cwd: directory,
        encoding: "utf-8",
      });

      if (result.error !== undefined) {
        throw result.error;
      }

      return result.stdout.split(`recount(${rule})`).length - 1;
    };

    return { valid: reportsIn("valid"), invalid: reportsIn("invalid") };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
