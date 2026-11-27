import { describe } from "@effect/vitest";

import { rpcHandlerTakesCommandRule } from "../rules/rpc-handler-takes-command.ts";
import { ruleTester } from "./rule-tester.ts";

describe("RPC handlers take the Command", () => {
  ruleTester.run(
    "refuses handlers that make a Command",
    rpcHandlerTakesCommandRule,
    {
      valid: [
        {
          code: `const command = CreateClientCommand.make({ name });`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-action-operations.ts",
        },
        {
          code: `const handler = (command) => fileOperations.create(command);`,
          filename: "packages/runtime-server/src/rpc/file.ts",
        },
      ],
      invalid: [
        {
          code: `const command = CreateFileCommand.make(payload);`,
          errors: 1,
          filename: "packages/runtime-server/src/rpc/file.ts",
        },
        {
          code: `const command = yield* CreateFileCommand.makeEffect(payload);`,
          errors: 1,
          filename: "packages/runtime-server/src/rpc/file.ts",
        },
      ],
    }
  );
});
