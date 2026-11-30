import { describe, expect, it } from "@effect/vitest";
import { ExternalScopeId, generateUuid, IntegrationId } from "@recount/kernel";
import { Effect, Layer, Redacted } from "effect";
import { HttpClient } from "effect/http";

import { Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "../../src/capabilities/import/commands.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import { ImportQueries } from "../../src/capabilities/import/import-queries.ts";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "../../src/capabilities/integration/commands.ts";
import { IntegrationOperations } from "../../src/capabilities/integration/integration-operations.ts";
import { IntegrationQueries } from "../../src/capabilities/integration/integration-queries.ts";
import {
  asWorkspaceMember,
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
  // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-type -- Generic helper constraint over any tagged error.
  function* <A, E extends { readonly _tag: string }>(
    action: Effect.Effect<
      A,
      E,
      | ImportOperations
      | ImportQueries
      | IntegrationOperations
      | IntegrationQueries
    >
  ) {
    const workspace = yield* seedWorkspace();

    const member = yield* seedUserWithWorkspaceMembership({
      workspace,
      role: "member",
    });

    const error = yield* action.pipe(asWorkspaceMember(member), Effect.flip);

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
      const refusal = yield* memberRefusal(
        ImportOperations.pipe(
          Effect.flatMap((importOperations) =>
            importOperations.apply(
              ApplyImportCommand.make({
                input: {
                  credentials: {
                    provider: "toggl",
                    secrets: { apiKey: Redacted.make("toggl-token") },
                    externalScopeId: ExternalScopeId.make("42"),
                  },
                  externalProjectIds: [],
                  clients: {},
                },
              })
            )
          )
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot import all Projects", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal(
        ImportOperations.pipe(
          Effect.flatMap((importOperations) =>
            importOperations.applyIntegration(
              ApplyIntegrationImportCommand.make({
                input: { id: integrationId },
              })
            )
          )
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot create an Integration", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal(
        IntegrationOperations.pipe(
          Effect.flatMap((integrationOperations) =>
            integrationOperations.connect(
              ConnectIntegrationCommand.make({
                input: {
                  credentials: {
                    provider: "linear",
                    secrets: { apiKey: Redacted.make("linear-token") },
                  },
                },
              })
            )
          )
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot delete an Integration", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal(
        IntegrationOperations.pipe(
          Effect.flatMap((integrationOperations) =>
            integrationOperations.disconnect(
              DisconnectIntegrationCommand.make({
                input: { id: integrationId },
              })
            )
          )
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot list external scopes", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal(
        ImportQueries.pipe(
          Effect.flatMap((importQueries) =>
            importQueries.listExternalScopes({
              provider: "toggl",
              secrets: { apiKey: Redacted.make("toggl-token") },
            })
          )
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot preview an Import", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal(
        ImportQueries.pipe(
          Effect.flatMap((importQueries) =>
            importQueries.preview({
              provider: "toggl",
              secrets: { apiKey: Redacted.make("toggl-token") },
              externalScopeId: ExternalScopeId.make("42"),
            })
          )
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );

  it.effect("a Member cannot list Integrations", () =>
    Effect.gen(function* () {
      const refusal = yield* memberRefusal(
        IntegrationQueries.pipe(
          Effect.flatMap((integrationQueries) => integrationQueries.list)
        )
      );

      expect(refusal).toBe("authorization/AuthorizationError");
    })
  );
});
