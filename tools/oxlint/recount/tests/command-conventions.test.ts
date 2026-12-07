import { describe } from "@effect/vitest";

import { commandConventionsRule } from "../rules/command-conventions.ts";
import { ruleTester } from "./rule-tester.ts";

describe("command-conventions", () => {
  ruleTester.run(
    "rejects a Command whose tag, binding and folder disagree",
    commandConventionsRule,
    {
      valid: [
        {
          code: `export const CreateClientCommand = WorkspaceCommand("client/CreateClient", {}, { rejects: [] });`,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `const Client = Schema.Struct({});`,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
      ],
      invalid: [
        {
          code: `export const CreateClientCommand = WorkspaceCommand("project/CreateClient", {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `export const CreateClientCommand = Kernel.WorkspaceCommand("project/CreateClient", {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `import { WorkspaceCommand as makeCmd } from "@recount/kernel"; export const CreateClientCommand = makeCmd("project/CreateClient", {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `export const NewClientCommand = WorkspaceCommand("client/CreateClient", {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `export const CreateClientCommand = WorkspaceCommand("CreateClient", {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `export const CreateClientCommand = WorkspaceCommand(tag, {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
      ],
    }
  );

  ruleTester.run(
    "requires kebab-case RPC tags and IPC channels",
    commandConventionsRule,
    {
      valid: [
        `Rpc.make("time-entry/list", {});`,
        `Rpc.make("sync/push", {});`,
        `defineIpcContract("work-suggestions/get-day", {});`,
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

  ruleTester.run(
    "refuses RPC handlers that make a Command",
    commandConventionsRule,
    {
      valid: [
        {
          code: `const command = CreateClientCommand.make({ name });`,
          filename:
            "packages/runtime-server/src/capabilities/import/import-server-only-operations.ts",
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
