import { describe } from "@effect/vitest";

import { rpcTagCaseRule } from "../rules/rpc-tag-case.ts";
import { ruleTester } from "./rule-tester.ts";

describe("rpc-tag-case", () => {
  ruleTester.run("requires kebab-case versioned RPC tags", rpcTagCaseRule, {
    valid: [
      `Rpc.make("v1/time-tracking/list-time-entries", {});`,
      `Rpc.make("v1/sync/push", {});`,
      `Schema.make("NotAnRpc");`,
    ],
    invalid: [
      { code: `Rpc.make("v1/integration/applyImport", {});`, errors: 1 },
      { code: `Rpc.make("integration/apply-import", {});`, errors: 1 },
      { code: `Rpc.make("v1/integration_import", {});`, errors: 1 },
    ],
  });
});
