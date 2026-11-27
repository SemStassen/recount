import { describe, expect, it } from "@effect/vitest";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { makeCommandEnvelope } from "@recount/domain/command";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import { Transaction } from "@recount/kernel";
import { Effect, Fiber, Latch, Layer, Redacted } from "effect";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { EncryptedValue, Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { loggedCommands } from "../harness/command-log.ts";
import {
  deliverAsWorkspaceMember,
  dispatchAsWorkspaceMember,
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
        dispatchAsWorkspaceMember(owner)(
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
        dispatchAsWorkspaceMember(owner)(createClient("Globex"))
      );

      yield* untilAdvisoryLockWaiters(1);

      yield* commitFirst.open;

      yield* Fiber.join(first);
      yield* Fiber.join(second);

      const logged = yield* loggedCommands();

      expect(logged.map(({ tag }) => tag)).toStrictEqual([
        "integration/ConnectIntegration",
        "client/CreateClient",
      ]);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live("applies one of two concurrent pushes of the same Command", () =>
    Effect.gen(function* () {
      const transaction = yield* Transaction;
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const lockHeld = yield* Latch.make();
      const releaseLock = yield* Latch.make();

      const lockHolder = yield* Effect.forkScoped(
        transaction.withTransaction(workspace.id)(
          lockHeld.open.pipe(Effect.andThen(releaseLock.await))
        )
      );

      yield* lockHeld.await;

      const envelope = makeCommandEnvelope(createClient("Acme"));

      const pushes = yield* Effect.forkScoped(
        Effect.all(
          [
            deliverAsWorkspaceMember(owner)(envelope),
            deliverAsWorkspaceMember(owner)(envelope),
          ],
          {
            concurrency: 2,
          }
        )
      );

      yield* untilAdvisoryLockWaiters(2);
      yield* releaseLock.open;
      yield* Fiber.join(lockHolder);

      const [first, second] = yield* Fiber.join(pushes);

      expect(second).toStrictEqual(first);
      expect(yield* loggedCommands()).toHaveLength(1);
    }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
