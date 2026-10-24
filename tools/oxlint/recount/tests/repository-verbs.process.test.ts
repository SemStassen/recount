import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("repository-verbs", () => {
  test("requires storage verbs on repository Shape members", () => {
    const reports = reportsPerCase("repository-verbs", {
      allowed: [
        `interface ClientRepositoryShape {
          readonly insert: (client: Client) => Effect<Client>;
          readonly update: (client: Client) => Effect<Client>;
          readonly upsert: (client: Client) => Effect<Client>;
          readonly delete: (client: Client) => Effect<void>;
          readonly findById: (id: ClientId) => Effect<Option<Client>>;
          readonly getById: (id: ClientId) => Effect<Client>;
          readonly listPending: () => Effect<Array<Client>>;
          insertCredentials(id: ClientId): Effect<void>;
        }`,
        `interface ClientQueriesShape { readonly loadSummary: () => Effect<Summary>; }`,
      ],
      rejected: [
        `interface SessionRepositoryShape { readonly setLastActiveWorkspace: () => Effect<void>; }`,
        `interface IntegrationRepositoryShape { readonly loadCredentials: () => Effect<Credentials>; }`,
        `interface ClientRepositoryShape { readonly save: (client: Client) => Effect<Client>; }`,
        `interface ClientRepositoryShape { readonly getter: () => Effect<Client>; }`,
        `interface ClientRepositoryShape { remove(client: Client): Effect<void>; }`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1]);
  });
});
