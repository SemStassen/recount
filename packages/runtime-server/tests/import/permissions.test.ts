import { describe, expect, it } from "@effect/vitest";
import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "@recount/domain/import";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "@recount/domain/integration";
import { ExternalScopeId, generateUuid, IntegrationId } from "@recount/kernel";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient } from "effect/http";

import { Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import type { SeededWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ImportQueries } from "../../src/capabilities/import/import-queries.ts";
import { IntegrationQueries } from "../../src/capabilities/integration/integration-queries.ts";
import {
  asWorkspaceMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

// A Member is refused before any request reaches a provider.
const unreachableHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make(() =>
    Effect.die(new Error("A refused action reached the provider"))
  )
);

const testEncryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

const integrationId = IntegrationId.make(generateUuid());

const memberRefusal = Effect.fnUntraced(
  function* <A, E extends { readonly _tag: string }, R>(
    action: (member: SeededWorkspaceMember) => Effect.Effect<A, E, R>
  ) {
    const workspace = yield* seedWorkspace();

    const member = yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "member",
    });

    const error = yield* action(member).pipe(Effect.flip);

    return error._tag;
  },
  Effect.provide([
    pgliteRuntimeTestLayer,
    unreachableHttpClientLayer,
    testEncryptionLayer,
  ])
);

describe("Import and Integration permissions", () => {
  it.effect("a Member cannot apply an Import", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        dispatchAs(member)(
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

  it.effect("a Member cannot import all Projects", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        dispatchAs(member)(
          ApplyIntegrationImportCommand.make({
            integrationId,
          })
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot create an Integration", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        dispatchAs(member)(
          ConnectIntegrationCommand.make({
            credentials: {
              provider: "linear",
              secrets: { apiKey: Redacted.make("linear-token") },
            },
          })
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot delete an Integration", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        dispatchAs(member)(
          DisconnectIntegrationCommand.make({
            integrationId,
          })
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot list external scopes", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        ImportQueries.pipe(
          Effect.flatMap((importQueries) =>
            importQueries.listExternalScopes({
              provider: "toggl",
              secrets: { apiKey: Redacted.make("toggl-token") },
            })
          ),
          asWorkspaceMember(member)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot preview an Import", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        ImportQueries.pipe(
          Effect.flatMap((importQueries) =>
            importQueries.preview({
              provider: "toggl",
              secrets: { apiKey: Redacted.make("toggl-token") },
              externalScopeId: ExternalScopeId.make("42"),
            })
          ),
          asWorkspaceMember(member)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot list Integrations", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal((member) =>
        IntegrationQueries.pipe(
          Effect.flatMap((integrationQueries) => integrationQueries.list),
          asWorkspaceMember(member)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );
});
