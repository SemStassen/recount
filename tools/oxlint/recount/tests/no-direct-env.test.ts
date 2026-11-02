import { describe } from "@effect/vitest";

import { noDirectEnvRule } from "../rules/no-direct-env.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-direct-env", () => {
  describe("requires Effect Config for direct, computed, optional, and destructured env access", () => {
    ruleTester.run("no-direct-env", noDirectEnvRule, {
      valid: [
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
      invalid: [
        {
          code: `import nodeProcess from "node:process"; const h = nodeProcess.env;`,
          errors: 1,
        },
        {
          code: `import * as processModule from "process"; const i = processModule.env;`,
          errors: 1,
        },
        {
          code: `import { env as environment } from "node:process";`,
          errors: 1,
        },
        { code: `const a = process.env.API_KEY;`, errors: 1 },
        { code: `const b = process["env"]["API_KEY"];`, errors: 1 },
        { code: `const c = process?.env?.API_KEY;`, errors: 1 },
        { code: `const d = (process).env;`, errors: 1 },
        { code: `const e = import.meta.env.VITE_API_URL;`, errors: 1 },
        { code: `const f = import.meta["env"];`, errors: 1 },
        { code: `const g = globalThis.process.env;`, errors: 1 },
        { code: `const { env: nodeEnv } = process;`, errors: 1 },
        { code: `const { ["env"]: viteEnv } = import.meta;`, errors: 1 },
        { code: `({ env: assignedEnv } = process);`, errors: 1 },
        { code: `const { API_KEY } = process.env;`, errors: 1 },
      ],
    });
  });
});
