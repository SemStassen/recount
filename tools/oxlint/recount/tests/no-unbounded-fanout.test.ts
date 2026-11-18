import { describe } from "@effect/vitest";

import { noUnboundedFanoutRule } from "../rules/no-unbounded-fanout.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-unbounded-fanout", () => {
  ruleTester.run(
    "rejects unbounded concurrency over runtime-sized collections",
    noUnboundedFanoutRule,
    {
      valid: [
        `Effect.all([listClients, listProjects], { concurrency: "unbounded" });`,
        `Effect.all({ clients: listClients, projects: listProjects }, { concurrency: "unbounded" });`,
        `Effect.all(effects);`,
        `Effect.all(effects, { concurrency: 10 });`,
        `Effect.forEach(items, f);`,
        `Effect.forEach(items, f, { concurrency: 4, discard: true });`,
        `Other.forEach(items, f, { concurrency: "unbounded" });`,
      ],
      invalid: [
        {
          code: `Effect.all(effects, { concurrency: "unbounded" });`,
          errors: 1,
        },
        {
          code: `Effect.all([...effects, extra], { concurrency: "unbounded" });`,
          errors: 1,
        },
        {
          code: `Effect.forEach(items, f, { concurrency: "unbounded", discard: true });`,
          errors: 1,
        },
        {
          code: `Effect.forEach(f, { concurrency: "unbounded" });`,
          errors: 1,
        },
        {
          code: `Effect.validate(items, f, { "concurrency": "unbounded" });`,
          errors: 1,
        },
      ],
    }
  );
});
