import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

/**
 * Lints each source as its own file through the real Oxlint plugin, with only
 * `recount/<rule>` enabled, and returns how often the rule fired per source so
 * one case firing twice cannot hide another that never fires.
 */
export function reportsPerCase(
  rule: string,
  sources: ReadonlyArray<string>,
  filename = "case.ts"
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

    for (const [index, source] of sources.entries()) {
      const file = path.join(directory, `case-${index}`, filename);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, source);
    }

    const result = spawnSync("vp", ["lint", ".", "--format", "json"], {
      cwd: directory,
      encoding: "utf-8",
    });

    if (result.error !== undefined) {
      throw result.error;
    }

    const reports = sources.map(() => 0);

    // Each JSON diagnostic lists its code before the file it was reported in.
    for (const match of result.stdout.matchAll(
      new RegExp(
        `"code": "recount\\(${rule}\\)"[^}]*?"filename": "case-(?<index>\\d+)/`,
        "gu"
      )
    )) {
      const index = Number(match.groups?.index);
      reports[index] = (reports[index] ?? 0) + 1;
    }

    return reports;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
