import { describe } from "@effect/vitest";

import { operationTagCaseRule } from "../rules/operation-tag-case.ts";
import { ruleTester } from "./rule-tester.ts";

describe("operation-tag-case", () => {
  ruleTester.run(
    "requires kebab-case RPC tags and IPC channels",
    operationTagCaseRule,
    {
      valid: [
        `Rpc.make("time-entry/list", {});`,
        `Rpc.make("sync/push", {});`,
        `defineIpcContract("work-suggestions/list-for-day", {});`,
        `Schema.make("NotAnRpc");`,
      ],
      invalid: [
        { code: `Rpc.make("integration/applyImport", {});`, errors: 1 },
        { code: `Rpc.make("v1/integration/apply-import", {});`, errors: 1 },
        { code: `Rpc.make("integration_import", {});`, errors: 1 },
        {
          code: `defineIpcContract("workSuggestions:listForDay", {});`,
          errors: 1,
        },
      ],
    }
  );
});
