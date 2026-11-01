import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("command-tag-matches-binding", () => {
  test("rejects a Command whose tag, binding and folder disagree", () => {
    const reports = reportsPerCase(
      "command-tag-matches-binding",
      {
        allowed: [
          `export const CreateClientCommand = TaggedCommand("client/CreateClient", {}, { rejects: [] });`,
          `const Client = Schema.Struct({});`,
        ],
        rejected: [
          `export const CreateClientCommand = TaggedCommand("project/CreateClient", {}, { rejects: [] });`,
          `export const NewClientCommand = TaggedCommand("client/CreateClient", {}, { rejects: [] });`,
          `export const CreateClientCommand = TaggedCommand("CreateClient", {}, { rejects: [] });`,
          `export const CreateClientCommand = TaggedCommand(tag, {}, { rejects: [] });`,
        ],
      },
      "packages/domain/src/client/commands.ts"
    );

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1]);
  });
});
