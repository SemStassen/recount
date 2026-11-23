import { describe } from "@effect/vitest";

import { noErrorRespellingRule } from "../rules/no-error-respelling.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-error-respelling", () => {
  ruleTester.run(
    "rejects a catch that fails with an error of the same name",
    noErrorRespellingRule,
    {
      valid: [
        `Effect.catchTags({ "SchemaError": () => Effect.fail(new HttpApiError.BadRequest()) });`,
        `Effect.catchTag("HttpClientError", (cause) => Effect.fail(new ScreenpipeError({ cause })));`,
        `Effect.catchTag("project/ProjectNotFoundError", () => Effect.succeed(null));`,
      ],
      invalid: [
        {
          code: `Effect.catchTags({ "project/ProjectNotFoundError": () => Effect.fail(new ProjectNotFoundError()) });`,
          errors: 1,
        },
        {
          code: `Effect.catchTags({ "integration/IntegrationNotFoundError": (error) => { return Effect.fail(new Rpc.IntegrationNotFoundError({ integrationId: error.integrationId })); } });`,
          errors: 1,
        },
        {
          code: `Effect.catchTag("workspace/WorkspaceSlugTakenError", () => Effect.fail(new WorkspaceSlugTakenError()));`,
          errors: 1,
        },
        {
          code: `Effect.catchTag("workspace/WorkspaceSlugTakenError", () => new WorkspaceSlugTakenError());`,
          errors: 1,
        },
      ],
    }
  );
});
