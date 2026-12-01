import { describe, expect, it } from "@effect/vitest";
import { untilAdvisoryLockWaiters } from "@recount/db/tests/harness/postgres";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import { generateUuid, IdempotencyKey, Transaction } from "@recount/kernel";
import { Effect, Fiber, Latch, Layer, Redacted } from "effect";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { EncryptedValue, Encryption } from "#encryption";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { storedResponses } from "../harness/idempotent-responses.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import {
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

describe("Workspace write order", () => {
  // Live clock: the lock check below polls Postgres on a real schedule.
  it.live(
    "serializes concurrent Commands of one Workspace in commit order",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const firstApplying = yield* Latch.make();
        const commitFirst = yield* Latch.make();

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

        const completed: Array<string> = [];

        const first = yield* Effect.forkScoped(
          dispatchAsWorkspaceMember(owner)(
            ConnectIntegrationCommand.make({
              credentials: {
                provider: "linear",
                secrets: { apiKey: Redacted.make("linear-token") },
              },
            })
          ).pipe(
            Effect.provide([holdingEncryptionLayer, linearLayer]),
            Effect.tap(() => Effect.sync(() => completed.push("first")))
          )
        );

        yield* firstApplying.await;

        const second = yield* Effect.forkScoped(
          dispatchAsWorkspaceMember(owner)(createClient("Globex")).pipe(
            Effect.tap(() => Effect.sync(() => completed.push("second")))
          )
        );

        yield* untilAdvisoryLockWaiters(1);

        yield* commitFirst.open;

        yield* Fiber.join(first);
        yield* Fiber.join(second);

        expect(completed).toStrictEqual(["first", "second"]);
        expect(yield* storedResponses()).toHaveLength(2);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );

  it.live(
    "applies one of two concurrent sync/push deliveries of the same key",
    () =>
      Effect.gen(function* () {
        const transaction = yield* Transaction;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(owner.user);
        const lockHeld = yield* Latch.make();
        const releaseLock = yield* Latch.make();

        const lockHolder = yield* Effect.forkScoped(
          transaction.withTransaction(workspace.id)(
            lockHeld.open.pipe(Effect.andThen(releaseLock.await))
          )
        );

        yield* lockHeld.await;

        const payload = {
          idempotencyKey: IdempotencyKey.make(generateUuid()),
          commands: [createClient("Acme")] as const,
        };

        const pushes = yield* Effect.forkScoped(
          Effect.all(
            [
              client["sync/push"](payload, inWorkspace(workspace.id)),
              client["sync/push"](payload, inWorkspace(workspace.id)),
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

        expect(first._tag).toBe("Applied");
        expect(second).toStrictEqual(first);
        expect(yield* storedResponses()).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(postgresRuntimeTestLayer))
  );
});
