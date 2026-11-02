import { describe } from "@effect/vitest";

import { capabilityRolesRule } from "../rules/capability-roles.ts";
import { ruleTester } from "./rule-tester.ts";

describe("capability-roles", () => {
  describe("keeps Operations off Queries and off other capabilities' repositories", () => {
    ruleTester.run("capability-roles", capabilityRolesRule, {
      valid: [
        {
          code: `import { ProjectRepository } from "./project-repository.ts";`,
          filename: "packages/domain/src/project/project-operations.ts",
        },
        {
          code: `import { ClientLookupRepository } from "#client";`,
          filename: "packages/domain/src/project/project-operations.ts",
        },
        {
          code: `import { ClientOperations } from "../client/index.ts";`,
          filename: "packages/domain/src/project/project-operations.ts",
        },
      ],
      invalid: [
        {
          code: `import { ClientRepository } from "#client/ports";`,
          errors: 1,
          filename: "packages/domain/src/project/project-operations.ts",
        },
        {
          code: `import { ClientQueries } from "@recount/runtime-server/client";`,
          errors: 1,
          filename: "packages/domain/src/project/project-operations.ts",
        },
      ],
    });
  });

  describe("keeps Queries off repositories, lookups and Operations", () => {
    ruleTester.run("capability-roles", capabilityRolesRule, {
      valid: [
        {
          code: `import { Database } from "@recount/db";`,
          filename:
            "packages/runtime-server/src/capabilities/integrations/integration-queries.ts",
        },
        {
          code: `import { ClientRow } from "@recount/domain/client/ports";`,
          filename:
            "packages/runtime-server/src/capabilities/integrations/integration-queries.ts",
        },
      ],
      invalid: [
        {
          code: `import { ClientIntegrationRepository } from "./client/client-integration-repository.ts";`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/integrations/integration-queries.ts",
        },
        {
          code: `import { ClientLookupRepository } from "@recount/domain/client";`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/integrations/integration-queries.ts",
        },
        {
          code: `import { IntegrationOperations } from "./integration-operations.ts";`,
          errors: 1,
          filename:
            "packages/runtime-server/src/capabilities/integrations/integration-queries.ts",
        },
      ],
    });
  });
});
