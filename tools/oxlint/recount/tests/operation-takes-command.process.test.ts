import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("operation-takes-command", () => {
  test("rejects Operations that do not take one Command", () => {
    const reports = reportsPerCase("operation-takes-command", {
      allowed: [
        `interface ClientOperationsShape { readonly archive: (command: ArchiveClientCommand) => void }`,
        `interface ClientQueriesShape { readonly getById: (id: ClientId) => void }`,
      ],
      rejected: [
        `interface ClientOperationsShape { readonly archive: (id: ClientId, archivedAt: Date) => void }`,
        `interface ClientOperationsShape { readonly create: (client: Client) => void }`,
        `interface SupportOperationsShape { readonly sendMessage: (message: string) => void }`,
        `interface ClientOperationsShape { archive(id: ClientId): void }`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1]);
  });
});
