import { describe, expect, it } from "@effect/vitest";
import { Database } from "@recount/db";
import {
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import { sql } from "drizzle-orm";
import { Effect, Fiber, Latch, Layer, Redacted, Schedule } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import {
  ApplyImportCommand,
  ClientImport,
} from "../../src/capabilities/integrations/commands.ts";
import { ImportLock } from "../../src/capabilities/integrations/import-lock.ts";
import { IntegrationOperations } from "../../src/capabilities/integrations/integration-operations.ts";
import { asMember, postgresRuntimeTestLayer } from "../harness/runtime.ts";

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

        const ownerMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const importProject = (externalProjectId: string) =>
          IntegrationOperations.pipe(
            asMember(ownerMember),
            Effect.flatMap((integrationOperations) =>
              integrationOperations.applyImport(
                ApplyImportCommand.make({
                  credentials: {
                    provider: "float",
                    secrets: { apiKey: Redacted.make("float-token") },
                  },
                  externalScopeId: ExternalScopeId.make("float"),
                  externalProjectIds: [
                    ExternalProjectId.make(externalProjectId),
                  ],
                  clients: {
                    [ExternalClientId.make("1")]:
                      ClientImport.cases.Create.make({}),
                  },
                })
              )
            )
          );

        const database = yield* Database;
        const transaction = yield* Transaction;

        const importLock = yield* ImportLock.pipe(
          Effect.provide(ImportLock.layer),
          Effect.provideService(WorkspaceActor, ownerMember.actor)
        );

        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        // Hold the lock, so that both Imports must be waiting before either one reads its links.
        const lockHolder = yield* Effect.forkScoped(
          transaction.run(
            Effect.gen(function* () {
              yield* importLock.acquire({
                provider: "float",
                externalScopeId: ExternalScopeId.make("float"),
              });
              yield* lockHeld.open;
              yield* releaseLock.await;
            })
          )
        );

        yield* lockHeld.await;

        const imports = yield* Effect.forkScoped(
          Effect.all([importProject("101"), importProject("102")], {
            concurrency: "unbounded",
          })
        );

        yield* database.drizzle
          .execute<{ waiting: number }>(
            sql`
              select count(*)::int as waiting from pg_locks
              join pg_database on pg_database.oid = pg_locks.database
              where datname = current_database() and locktype = 'advisory' and not granted
            `,
            "objects"
          )
          .pipe(
            Effect.orDie,
            Effect.repeat({
              schedule: Schedule.spaced("20 millis"),
              until: ([row]) => row?.waiting === 2,
            }),
            Effect.timeoutOrElse({
              duration: "5 seconds",
              orElse: () =>
                Effect.die(
                  new Error("The Imports did not wait for the import lock.")
                ),
            })
          );

        yield* releaseLock.open;
        yield* Fiber.join(lockHolder);
        yield* Fiber.join(imports);

        const clientQueries = yield* ClientQueries.pipe(asMember(ownerMember));

        expect(
          (yield* clientQueries.list).map((client) => client.name)
        ).toStrictEqual(["Acme"]);
      }).pipe(
        Effect.scoped,
        Effect.provide([postgresRuntimeTestLayer, floatHttpClientLayer])
      ),
    { timeout: 15_000 }
  );
});
