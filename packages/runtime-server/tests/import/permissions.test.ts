import { describe, expect, it } from "@effect/vitest";
import { ApplyImportCommand } from "@recount/domain/import";
import { ExternalScopeId } from "@recount/kernel";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ImportQueries } from "../../src/capabilities/import/import-queries.ts";
import { IntegrationQueries } from "../../src/capabilities/integration/integration-queries.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  dispatchAsWorkspaceMember,
} from "../harness/runtime.ts";

// A Member is refused before any request reaches a provider.
const unreachableHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make(() =>
    Effect.die(new Error("A refused action reached the provider"))
  )
);

const memberRefusal = Effect.fnUntraced(
  // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-type -- Generic helper constraint over any tagged error.
  function* <A, E extends { readonly _tag: string }, R>(
    action: (workspaceMember: SeededWorkspaceMember) => Effect.Effect<A, E, R>
  ) {
    const workspace = yield* seedWorkspace();

    const workspaceMember = yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "member",
    });

    const error = yield* action(workspaceMember).pipe(Effect.flip);

    return error._tag;
  },
  Effect.provide([pgliteRuntimeTestLayer, unreachableHttpClientLayer])
);

describe("Import and Integration permissions", () => {
  it.effect(
    "refuses a Member's Import before any request reaches the provider",
    () =>
      Effect.gen(function* () {
        const refusal = yield* memberRefusal((workspaceMember) =>
          dispatchAsWorkspaceMember(workspaceMember)(
            ApplyImportCommand.make({
              credentials: {
                provider: "toggl",
                secrets: { apiKey: Redacted.make("toggl-token") },
                externalScopeId: ExternalScopeId.make("42"),
              },
              externalProjectIds: [],
              clients: {},
            })
          )
        );

        expect(refusal).toBe("authorization/AuthorizationError");
      })
  );

  it.effect("a Member cannot list external scopes", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((workspaceMember) =>
        ImportQueries.pipe(
          Effect.flatMap((importQueries) =>
            importQueries.listExternalScopes({
              provider: "toggl",
              secrets: { apiKey: Redacted.make("toggl-token") },
            })
          ),
          asWorkspaceMember(workspaceMember)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot preview an Import", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((workspaceMember) =>
        ImportQueries.pipe(
          Effect.flatMap((importQueries) =>
            importQueries.preview({
              provider: "toggl",
              secrets: { apiKey: Redacted.make("toggl-token") },
              externalScopeId: ExternalScopeId.make("42"),
            })
          ),
          asWorkspaceMember(workspaceMember)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot list Integrations", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((workspaceMember) =>
        IntegrationQueries.pipe(
          Effect.flatMap((integrationQueries) => integrationQueries.list),
          asWorkspaceMember(workspaceMember)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );
});
