import { describe } from "@effect/vitest";

import { commandTagMatchesBindingRule } from "../rules/command-tag-matches-binding.ts";
import { ruleTester } from "./rule-tester.ts";

describe("command-tag-matches-binding", () => {
  ruleTester.run(
    "rejects a Command whose tag, binding and folder disagree",
    commandTagMatchesBindingRule,
    {
      valid: [
        {
          code: `export const CreateClientCommand = WorkspaceCommand("client/CreateClient", {}, { rejects: [] });`,
          filename: "packages/domain/src/client/sync-commands.ts",
        },
        {
          code: `export const CreateWorkspaceCommand = UserCommand("workspace/CreateWorkspace", {}, { rejects: [] });`,
          filename: "packages/domain/src/workspace/action-commands.ts",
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
          code: `export const CreateWorkspaceCommand = UserCommand("project/CreateWorkspace", {}, { rejects: [] });`,
          errors: 1,
          filename: "packages/domain/src/workspace/action-commands.ts",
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
});
