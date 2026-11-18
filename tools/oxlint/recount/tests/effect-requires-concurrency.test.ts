import { describe } from "@effect/vitest";

import { effectRequiresConcurrencyRule } from "../rules/effect-requires-concurrency.ts";
import { ruleTester } from "./rule-tester.ts";

describe("effect-requires-concurrency", () => {
  ruleTester.run(
    "requires explicit concurrency and bounds runtime-sized collections",
    effectRequiresConcurrencyRule,
    {
      valid: [
        `Effect.all(effects, { concurrency: 10 });`,
        `Effect.all(effects, { concurrency: getConcurrency() });`,
        `Effect.all([listClients, listProjects], { concurrency: "unbounded" });`,
        `Effect.all({ clients: listClients, projects: listProjects }, { discard: true, concurrency: "unbounded" });`,
        `Effect.forEach(items, f, { concurrency: 1 });`,
        `Effect.forEach(items, f, { concurrency: 4, discard: true });`,
        `Effect.forEach(f, { concurrency: 1 });`,
        `Other.all(effects);`,
        `Other.forEach(items, f, { concurrency: "unbounded" });`,
      ],
      invalid: [
        {
          code: `Effect.all([Effect.succeed({ concurrency: 10 })]);`,
          errors: [{ messageId: "missing" }],
        },
        { code: `Effect.all(effects);`, errors: [{ messageId: "missing" }] },
        {
          code: `Effect.all(effects, {});`,
          errors: [{ messageId: "missing" }],
        },
        {
          code: `Effect.all(effects, options);`,
          errors: [{ messageId: "missing" }],
        },
        {
          code: `Effect.all(effects, { ...options });`,
          errors: [{ messageId: "missing" }],
        },
        {
          code: `Effect.forEach(items, f, { discard: true });`,
          errors: [{ messageId: "missing" }],
        },
        { code: `Effect.forEach(f);`, errors: [{ messageId: "missing" }] },
        {
          code: `Effect.validate(items, f);`,
          errors: [{ messageId: "missing" }],
        },
        {
          code: `Effect.all(effects, { concurrency: "unbounded" });`,
          errors: [{ messageId: "unbounded" }],
        },
        {
          code: `Effect.all([...effects, extra], { concurrency: "unbounded" });`,
          errors: [{ messageId: "unbounded" }],
        },
        {
          code: `Effect.forEach(items, f, { concurrency: "unbounded", discard: true });`,
          errors: [{ messageId: "unbounded" }],
        },
        {
          code: `Effect.forEach(f, { concurrency: "unbounded" });`,
          errors: [{ messageId: "unbounded" }],
        },
        {
          code: `Effect.validate(items, f, { "concurrency": "unbounded" });`,
          errors: [{ messageId: "unbounded" }],
        },
      ],
    }
  );
});
