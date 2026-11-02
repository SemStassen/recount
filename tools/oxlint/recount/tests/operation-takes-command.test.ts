import { describe } from "@effect/vitest";

import { operationTakesCommandRule } from "../rules/operation-takes-command.ts";
import { ruleTester } from "./rule-tester.ts";

describe("operation-takes-command", () => {
  describe("rejects Operations that do not take one Command", () => {
    ruleTester.run("operation-takes-command", operationTakesCommandRule, {
      valid: [
        `interface ClientOperationsShape { readonly archive: (command: ArchiveClientCommand) => void }`,
        `interface ClientQueriesShape { readonly getById: (id: ClientId) => void }`,
      ],
      invalid: [
        {
          code: `interface ClientOperationsShape { readonly archive: (id: ClientId, archivedAt: Date) => void }`,
          errors: 1,
        },
        {
          code: `interface ClientOperationsShape { readonly create: (client: Client) => void }`,
          errors: 1,
        },
        {
          code: `interface SupportOperationsShape { readonly sendMessage: (message: string) => void }`,
          errors: 1,
        },
        {
          code: `interface ClientOperationsShape { archive(id: ClientId): void }`,
          errors: 1,
        },
      ],
    });
  });
});
