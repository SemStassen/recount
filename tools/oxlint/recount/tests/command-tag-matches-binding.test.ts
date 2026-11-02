import { describe } from "@effect/vitest";

import { commandTagMatchesBindingRule } from "../rules/command-tag-matches-binding.ts";
import { ruleTester } from "./rule-tester.ts";

describe("command-tag-matches-binding", () => {
  describe("rejects a Command whose tag, binding and folder disagree", () => {
    ruleTester.run(
      "command-tag-matches-binding",
      commandTagMatchesBindingRule,
      {
        valid: [
          {
            code: `export const CreateClientCommand = TaggedCommand("client/CreateClient", {}, { rejects: [] });`,
            filename: "packages/domain/src/client/commands.ts",
          },
          {
            code: `const Client = Schema.Struct({});`,
            filename: "packages/domain/src/client/commands.ts",
          },
        ],
        invalid: [
          {
            code: `export const CreateClientCommand = TaggedCommand("project/CreateClient", {}, { rejects: [] });`,
            errors: 1,
            filename: "packages/domain/src/client/commands.ts",
          },
          {
            code: `export const NewClientCommand = TaggedCommand("client/CreateClient", {}, { rejects: [] });`,
            errors: 1,
            filename: "packages/domain/src/client/commands.ts",
          },
          {
            code: `export const CreateClientCommand = TaggedCommand("CreateClient", {}, { rejects: [] });`,
            errors: 1,
            filename: "packages/domain/src/client/commands.ts",
          },
          {
            code: `export const CreateClientCommand = TaggedCommand(tag, {}, { rejects: [] });`,
            errors: 1,
            filename: "packages/domain/src/client/commands.ts",
          },
        ],
      }
    );
  });
});
