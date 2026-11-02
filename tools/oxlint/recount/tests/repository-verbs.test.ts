import { describe } from "@effect/vitest";

import { repositoryVerbsRule } from "../rules/repository-verbs.ts";
import { ruleTester } from "./rule-tester.ts";

describe("repository-verbs", () => {
  describe("requires storage verbs on repository Shape members", () => {
    ruleTester.run("repository-verbs", repositoryVerbsRule, {
      valid: [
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
      invalid: [
        {
          code: `interface SessionRepositoryShape { readonly setLastActiveWorkspace: () => Effect<void>; }`,
          errors: 1,
        },
        {
          code: `interface IntegrationRepositoryShape { readonly loadCredentials: () => Effect<Credentials>; }`,
          errors: 1,
        },
        {
          code: `interface ClientRepositoryShape { readonly save: (client: Client) => Effect<Client>; }`,
          errors: 1,
        },
        {
          code: `interface ClientRepositoryShape { readonly getter: () => Effect<Client>; }`,
          errors: 1,
        },
        {
          code: `interface ClientRepositoryShape { remove(client: Client): Effect<void>; }`,
          errors: 1,
        },
      ],
    });
  });
});
