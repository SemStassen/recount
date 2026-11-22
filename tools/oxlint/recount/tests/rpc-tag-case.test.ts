import { describe } from "@effect/vitest";

import { rpcTagCaseRule } from "../rules/rpc-tag-case.ts";
import { ruleTester } from "./rule-tester.ts";

describe("rpc-tag-case", () => {
  ruleTester.run("requires kebab-case RPC tags", rpcTagCaseRule, {
    valid: [
      `Rpc.make("time-entry/list", {});`,
      `Rpc.make("sync/push", {});`,
      `Schema.make("NotAnRpc");`,
    ],
    invalid: [
      { code: `Rpc.make("integration/applyImport", {});`, errors: 1 },
      { code: `Rpc.make("v1/integration/apply-import", {});`, errors: 1 },
      { code: `Rpc.make("integration_import", {});`, errors: 1 },
    ],
  });
});
