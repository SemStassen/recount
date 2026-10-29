import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("capability-roles", () => {
  test("keeps Operations off Queries and off other capabilities' repositories", () => {
    const reports = reportsPerCase(
      "capability-roles",
      {
        allowed: [
          `import { ProjectRepository } from "./project-repository.ts";`,
          `import { ClientLookupRepository } from "#client";`,
          `import { ClientOperations } from "../client/index.ts";`,
        ],
        rejected: [
          `import { ClientRepository } from "#client/ports";`,
          `import { ClientQueries } from "@recount/runtime-server/client";`,
        ],
      },
      "packages/domain/src/project/project-operations.ts"
    );

    expect(reports.allowed).toStrictEqual([0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });

  test("keeps Queries off repositories, lookups and Operations", () => {
    const reports = reportsPerCase(
      "capability-roles",
      {
        allowed: [
          `import { Database } from "@recount/db";`,
          `import { ClientRow } from "@recount/domain/client/ports";`,
        ],
        rejected: [
          `import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";`,
          `import { ClientLookupRepository } from "@recount/domain/client";`,
          `import { IntegrationOperations } from "./integration-operations.ts";`,
        ],
      },
      "packages/runtime-server/src/capabilities/integrations/integration-queries.ts"
    );

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1]);
  });
});
