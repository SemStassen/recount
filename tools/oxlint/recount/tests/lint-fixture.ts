import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pluginPath = fileURLToPath(new URL("../index.ts", import.meta.url));

interface Cases {
  readonly allowed?: ReadonlyArray<string>;
  readonly rejected?: ReadonlyArray<string>;
}

/**
 * Lints each source as a separate file through the real Oxlint plugin, with
 * only `recount/<rule>` enabled. Returns the number of reports for each source,
 * so a case that fires twice cannot hide a case that never fires. Both groups
 * use one lint run, because the linter start takes most of a test's time.
 */
export function reportsPerCase(
  rule: string,
  { allowed = [], rejected = [] }: Cases,
  filename = "case.ts"
) {
  const sources = [...allowed, ...rejected];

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

    // Vitest parallelizes fixtures. Each small lint run needs only one thread.
    const result = spawnSync(
      "vp",
      ["lint", ".", "--format", "json", "--threads", "1"],
      {
        cwd: directory,
        encoding: "utf-8",
      }
    );

    if (result.error !== undefined) {
      throw result.error;
    }

    // oxlint-disable-next-line anti-slop/require-safety-comment-for-type-assertion, typescript/no-unsafe-type-assertion -- vp lint's JSON report shape.
    const { diagnostics } = JSON.parse(result.stdout) as {
      readonly diagnostics: ReadonlyArray<{
        readonly code: string;
        readonly filename: string;
      }>;
    };

    const reports = sources.map(
      (_, index) =>
        diagnostics.filter(
          (diagnostic) =>
            diagnostic.code === `recount(${rule})` &&
            diagnostic.filename.startsWith(`case-${index}/`)
        ).length
    );

    return {
      allowed: reports.slice(0, allowed.length),
      rejected: reports.slice(allowed.length),
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
