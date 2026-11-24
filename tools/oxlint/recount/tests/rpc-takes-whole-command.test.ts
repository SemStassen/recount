import { describe } from "@effect/vitest";

import { rpcTakesWholeCommandRule } from "../rules/rpc-takes-whole-command.ts";
import { ruleTester } from "./rule-tester.ts";

describe("RPCs take the whole Command", () => {
  ruleTester.run(
    "refuses RPCs and handlers that rebuild a Command",
    rpcTakesWholeCommandRule,
    {
      valid: [
        {
          code: `const rpc = commandRpc(CreateFileCommand, Schema.Void);`,
          filename: "packages/protocol/src/rpc/file.ts",
        },
        {
          code: `const rpc = Rpc.make("project/list", { success: Schema.Array(ProjectView) });`,
          filename: "packages/protocol/src/rpc/project.ts",
        },
        {
          code: `const rpc = Rpc.make("sync/push", { payload: Schema.Struct({ commands: Schema.Array(SyncCommand) }) });`,
          filename: "packages/protocol/src/rpc/sync.ts",
        },
        {
          code: `const command = CreateClientCommand.make({ input });`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-operations.ts",
        },
      ],
      invalid: [
        {
          code: `const rpc = Rpc.make("file/create", { payload: CreateFileCommand.fields.input });`,
          errors: 1,
          filename: "packages/protocol/src/rpc/file.ts",
        },
        {
          code: `const rpc = Rpc.make("file/create", { error: Schema.Union(CreateFileCommand.rejections) });`,
          errors: 1,
          filename: "packages/protocol/src/rpc/file.ts",
        },
        {
          code: `const command = CreateFileCommand.make({ input: payload });`,
          errors: 1,
          filename: "packages/runtime-server/src/rpc/file.ts",
        },
      ],
    }
  );
});
