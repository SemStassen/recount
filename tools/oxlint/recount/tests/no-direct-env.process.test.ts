import { describe, expect, test } from "vite-plus/test";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-direct-env", () => {
  test("requires Effect Config for direct, computed, optional, and destructured env access", () => {
    const reports = reportsPerCase("no-direct-env", {
      allowed: [
        `import { Config } from "effect"; const key = Config.String("API_KEY");`,
        `import { ConfigProvider } from "effect"; const provider = ConfigProvider.fromEnv();`,
        `const mode = import.meta.url;`,
        `const platform = process.platform;`,
        `const value = settings.env;`,
        `function local(process: { env: string }) { return process.env; }`,
        `function localGlobal(globalThis: { process: { env: string } }) {
          return globalThis.process.env;
        }`,
      ],
      rejected: [
        `import nodeProcess from "node:process"; const h = nodeProcess.env;`,
        `import * as processModule from "process"; const i = processModule.env;`,
        `import { env as environment } from "node:process";`,
        `const a = process.env.API_KEY;`,
        `const b = process["env"]["API_KEY"];`,
        `const c = process?.env?.API_KEY;`,
        `const d = (process).env;`,
        `const e = import.meta.env.VITE_API_URL;`,
        `const f = import.meta["env"];`,
        `const g = globalThis.process.env;`,
        `const { env: nodeEnv } = process;`,
        `const { ["env"]: viteEnv } = import.meta;`,
        `({ env: assignedEnv } = process);`,
        `const { API_KEY } = process.env;`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([
      1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    ]);
  });
});
