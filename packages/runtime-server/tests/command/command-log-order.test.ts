import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { makeCommandEnvelope } from "@recount/domain/command";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import { Effect, Fiber, Latch, Layer, Redacted } from "effect";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { EncryptedValue, Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  deliverAs,
  dispatchAs,
  postgresRuntimeTestLayer,
} from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ name: ClientName.make(name) });

const linearLayer = Layer.succeed(
  LinearApiClient,
  LinearApiClient.of(() => ({
    getOrganization: Effect.succeed({ id: "linear-org-1" }),
    listActiveProjects: Effect.succeed([]),
  }))
);

describe("Command Log order", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live("appends the Commands of one Workspace in commit order", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const firstApplying = yield* Latch.make();
      const commitFirst = yield* Latch.make();

      // The first Command holds the Workspace inside its transaction, so the second one must wait for it.
      const holdingEncryptionLayer = Layer.succeed(
        Encryption,
        Encryption.of({
          encrypt: () =>
            firstApplying.open.pipe(
              Effect.andThen(commitFirst.await),
              Effect.as(
                EncryptedValue.make({ iv: "iv", ciphertext: "ciphertext" })
              )
            ),
          decrypt: () => Effect.die(new Error("Unexpected decryption")),
        })
      );

      const first = yield* Effect.forkScoped(
        dispatchAs(owner)(
          ConnectIntegrationCommand.make({
            credentials: {
              provider: "linear",
              secrets: { apiKey: Redacted.make("linear-token") },
            },
          })
        ).pipe(Effect.provide([holdingEncryptionLayer, linearLayer]))
      );

      yield* firstApplying.await;

      const second = yield* Effect.forkScoped(
        dispatchAs(owner)(createClient("Globex"))
      );

      yield* untilAdvisoryLockWaiters(1);

      yield* commitFirst.open;

      yield* Fiber.join(first);
      yield* Fiber.join(second);

      const database = yield* Database;

      const logged = yield* database.drizzle
        .select({ tag: commandLogTable.tag })
        .from(commandLogTable)
        .orderBy(commandLogTable.seq)
        .execute();

      expect(logged).toStrictEqual([
        { tag: "integration/ConnectIntegration" },
        { tag: "client/CreateClient" },
      ]);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live("applies one of two concurrent pushes of the same Command", () =>
    Effect.gen(function* () {
      const owner = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "owner",
      });

      const envelope = makeCommandEnvelope(createClient("Acme"));

      const [first, second] = yield* Effect.all(
        [deliverAs(owner)(envelope), deliverAs(owner)(envelope)],
        { concurrency: 2 }
      );

      const database = yield* Database;

      expect(second).toStrictEqual(first);

      const rows = yield* database.drizzle
        .select()
        .from(commandLogTable)
        .execute();

      expect(rows).toHaveLength(1);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
