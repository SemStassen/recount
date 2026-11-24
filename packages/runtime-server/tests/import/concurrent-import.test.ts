import { describe, expect, it } from "@effect/vitest";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import { ClientImport, ApplyImportCommand } from "@recount/domain/import";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import {
  ExternalClientId,
  ExternalProjectId,
  Transaction,
} from "@recount/kernel";
import { Effect, Fiber, Latch, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import {
  asWorkspaceMember,
  deliverAs,
  dispatchAs,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

// Both Float projects belong to one Float client, so both Imports try to create its Client.
const floatResponse = (
  request: HttpClientRequest.HttpClientRequest,
  url: URL
) =>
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
  );

const floatHttpClientLayer = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make(floatResponse)
);

// Holds every Float request until `release` opens.
const heldFloatHttpClientLayer = (held: Latch.Latch, release: Latch.Latch) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      held.open.pipe(
        Effect.andThen(release.await),
        Effect.andThen(floatResponse(request, url))
      )
    )
  );

const importCommand = (externalProjectId: string) =>
  ApplyImportCommand.make({
    credentials: {
      provider: "float",
      secrets: { apiKey: Redacted.make("float-token") },
    },
    externalProjectIds: [ExternalProjectId.make(externalProjectId)],
    clients: {
      [ExternalClientId.make("1")]: ClientImport.cases.Create.make({}),
    },
  });

describe("Concurrent Float imports", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "wait for each other and create one Client for an external client they share",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const ownerWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const importProject = (externalProjectId: string) =>
          dispatchAs(ownerWorkspaceMember)(importCommand(externalProjectId));

        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        // Hold the Workspace's write order, so that both Imports must be waiting before either one reads its links.
        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            lockHeld.open.pipe(Effect.andThen(releaseLock.await))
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

  it.live(
    "applies one Import envelope once when it is delivered twice at the same time",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const ownerWorkspaceMember = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const envelope = WorkspaceCommandEnvelope.make({
          command: importCommand("101"),
        });

        const results = yield* Effect.all(
          [
            deliverAs(ownerWorkspaceMember)(envelope),
            deliverAs(ownerWorkspaceMember)(envelope),
          ],
          { concurrency: "unbounded" }
        );

        const projectQueries = yield* ProjectQueries.pipe(
          asWorkspaceMember(ownerWorkspaceMember)
        );

        expect(results).toStrictEqual([{ imported: 1 }, { imported: 1 }]);
        expect(yield* projectQueries.list).toHaveLength(1);
      }).pipe(
        Effect.scoped,
        Effect.provide([postgresRuntimeTestLayer, floatHttpClientLayer])
      )
  );

  it.live("holds no lock while reading Float, so other writes go ahead", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const ownerWorkspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const held = yield* Latch.make();
      const release = yield* Latch.make();

      const pendingImport = yield* Effect.forkScoped(
        dispatchAs(ownerWorkspaceMember)(importCommand("101")).pipe(
          Effect.provide(heldFloatHttpClientLayer(held, release))
        )
      );

      yield* held.await;

      yield* dispatchAs(ownerWorkspaceMember)(
        CreateClientCommand.make({ name: ClientName.make("Globex") })
      );

      yield* release.open;
      yield* Fiber.join(pendingImport);

      const clientQueries = yield* ClientQueries.pipe(
        asWorkspaceMember(ownerWorkspaceMember)
      );

      expect(
        (yield* clientQueries.list).map((client) => client.name).toSorted()
      ).toStrictEqual(["Acme", "Globex"]);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
