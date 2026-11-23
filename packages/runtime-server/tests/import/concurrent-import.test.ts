import { describe, expect, it } from "@effect/vitest";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { ClientImport } from "@recount/domain/import";
import { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Effect, Fiber, Latch, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ApplyImportCommand } from "../../src/capabilities/import/commands.ts";
import { ImportOperations } from "../../src/capabilities/import/import-operations.ts";
import {
  asWorkspaceMember,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

// Both Float projects belong to one Float client, so both Imports try to create its Client.
const floatHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request, url) =>
    Effect.succeed(
      HttpClientResponse.fromWeb(
        request,
        Response.json(
          url.pathname === "/v3/projects"
            ? [
                { project_id: 101, name: "Acme website", client_id: 1 },
                { project_id: 102, name: "Acme app", client_id: 1 },
              ]
            : [{ client_id: 1, name: "Acme" }],
          { headers: { "X-Pagination-Page-Count": "1" } }
        )
      )
    )
  )
);

describe("Concurrent Float imports", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "wait for each other and create one Client for an external client they share",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const ownerWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const importProject = (externalProjectId: string) =>
          ImportOperations.pipe(
            asWorkspaceMember(ownerWorkspaceMember),
            Effect.flatMap((importOperations) =>
              importOperations.apply(
                ApplyImportCommand.make({
                  input: {
                    credentials: {
                      provider: "float",
                      secrets: { apiKey: Redacted.make("float-token") },
                    },
                    externalProjectIds: [
                      ExternalProjectId.make(externalProjectId),
                    ],
                    clients: {
                      [ExternalClientId.make("1")]:
                        ClientImport.cases.Create.make({}),
                    },
                  },
                })
              )
            )
          );

        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        // Hold the Workspace's write order, so that both Imports must be waiting before either one reads its links.
        const lockHolder = yield* Effect.forkScoped(
          CommandDispatcher.pipe(
            Effect.flatMap((commandDispatcher) =>
              commandDispatcher.withTransaction(ApplyImportCommand, () =>
                lockHeld.open.pipe(Effect.andThen(releaseLock.await))
              )
            ),
            asWorkspaceMember(ownerWorkspaceMember)
          )
        );

        yield* lockHeld.await;

        const imports = yield* Effect.forkScoped(
          Effect.all([importProject("101"), importProject("102")], {
            concurrency: "unbounded",
          })
        );

        yield* untilAdvisoryLockWaiters(2);

        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);
        yield* Fiber.join(imports);

        const clientQueries = yield* ClientQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        expect(
          (yield* clientQueries.list).map((client) => client.name)
        ).toStrictEqual(["Acme"]);
      }).pipe(
        Effect.scoped,
        Effect.provide([postgresRuntimeTestLayer, floatHttpClientLayer])
      )
  );
});
