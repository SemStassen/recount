import { describe, expect, it } from "@effect/vitest";
import { clientsTable, Database } from "@recount/db";
import { ClientName, CreateClientCommand } from "@recount/domain/client";
import {
  generateUuid,
  IdempotencyExpiredError,
  IdempotencyKey,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import { Effect, Option, Schema } from "effect";
import { TestClock } from "effect/testing";

import { IdempotentResponses, makeVersionedResponseCodec } from "#command";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { storedResponses } from "../harness/idempotent-responses.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ name: ClientName.make(name) });

describe(IdempotentResponses, () => {
  it.effect("keeps the idempotency keys of each Workspace apart", () =>
    Effect.gen(function* () {
      const [first, second] = yield* Effect.all([
        seedWorkspace(),
        seedWorkspace(),
      ]);

      const [firstOwner, secondOwner] = yield* Effect.all([
        seedUserWithWorkspaceMembership({ workspace: first, role: "owner" }),
        seedUserWithWorkspaceMembership({ workspace: second, role: "owner" }),
      ]);

      const [firstClient, secondClient] = yield* Effect.all([
        appRpcClientAs(firstOwner.user),
        appRpcClientAs(secondOwner.user),
      ]);

      const sharedKey = IdempotencyKey.make(generateUuid());

      const firstOutcome = yield* firstClient["sync/push"](
        { idempotencyKey: sharedKey, commands: [createClient("Acme")] },
        inWorkspace(first.id)
      );

      const secondOutcome = yield* secondClient["sync/push"](
        { idempotencyKey: sharedKey, commands: [createClient("Globex")] },
        inWorkspace(second.id)
      );

      expect(firstOutcome._tag).toBe("Applied");
      expect(secondOutcome._tag).toBe("Applied");
      expect(secondOutcome).not.toStrictEqual(firstOutcome);

      const responses = yield* storedResponses();

      expect(
        responses.map(({ workspaceId }) => workspaceId).toSorted()
      ).toStrictEqual([first.id, second.id].toSorted());
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "fails sync/push with IdempotencyExpiredError after TTL without re-applying while fresh keys still replay",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const client = yield* appRpcClientAs(owner.user);
        const expiredKey = IdempotencyKey.make(generateUuid());
        const freshKey = IdempotencyKey.make(generateUuid());

        yield* client["sync/push"](
          { idempotencyKey: expiredKey, commands: [createClient("Old")] },
          inWorkspace(workspace.id)
        );

        yield* TestClock.adjust("6 days");

        const freshFirst = yield* client["sync/push"](
          { idempotencyKey: freshKey, commands: [createClient("Fresh")] },
          inWorkspace(workspace.id)
        );

        yield* TestClock.adjust("2 days");

        const expiredError = yield* client["sync/push"](
          {
            idempotencyKey: expiredKey,
            commands: [createClient("ShouldNotApply")],
          },
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(expiredError).toStrictEqual(
          new IdempotencyExpiredError({ idempotencyKey: expiredKey })
        );

        const freshReplay = yield* client["sync/push"](
          { idempotencyKey: freshKey, commands: [createClient("Fresh")] },
          inWorkspace(workspace.id)
        );

        expect(freshReplay).toStrictEqual(freshFirst);

        const clients = yield* database.drizzle
          .select({ name: clientsTable.name })
          .from(clientsTable)
          .execute();

        expect(clients.map(({ name }) => name).toSorted()).toStrictEqual([
          "Fresh",
          "Old",
        ]);
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "replays v1 and v2 response schemas in both directions across a rolling deploy",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const ResultV1 = Schema.Struct({
          id: Schema.String,
          name: Schema.String,
        });

        const ResultV2 = Schema.Struct({
          id: Schema.String,
          name: Schema.String,
          color: Schema.String,
          summary: Schema.optional(Schema.String),
        });

        const codecV1 = makeVersionedResponseCodec({
          schema: ResultV1,
          version: 1,
        });

        const codecV2 = makeVersionedResponseCodec({
          schema: ResultV2,
          version: 2,
          upcast: (fromVersion, raw) => {
            if (fromVersion === 1 && Schema.is(ResultV1)(raw)) {
              return { id: raw.id, name: raw.name, color: "#ffffff" };
            }

            return raw;
          },
        });

        const keyFromV1 = IdempotencyKey.make(generateUuid());
        const keyFromV2 = IdempotencyKey.make(generateUuid());
        const transaction = yield* Transaction;

        yield* transaction.withTransaction(workspace.id)(
          Effect.gen(function* () {
            const idempotentResponses = yield* IdempotentResponses;

            yield* idempotentResponses.store({
              idempotencyKey: keyFromV1,
              operation: "project/CreateProject",
              codec: codecV1,
              value: { id: "p-1", name: "Legacy" },
            });

            const v2ReadsV1 = yield* idempotentResponses.find({
              idempotencyKey: keyFromV1,
              operation: "project/CreateProject",
              codec: codecV2,
            });

            expect(v2ReadsV1).toStrictEqual(
              Option.some({ id: "p-1", name: "Legacy", color: "#ffffff" })
            );

            yield* idempotentResponses.store({
              idempotencyKey: keyFromV2,
              operation: "project/CreateProject",
              codec: codecV2,
              value: {
                id: "p-2",
                name: "Modern",
                color: "#22c55e",
                summary: "Q4",
              },
            });

            const v1ReadsV2 = yield* idempotentResponses.find({
              idempotencyKey: keyFromV2,
              operation: "project/CreateProject",
              codec: codecV1,
            });

            expect(v1ReadsV2).toStrictEqual(
              Option.some({ id: "p-2", name: "Modern" })
            );
          }).pipe(
            Effect.provide(IdempotentResponses.layer),
            Effect.provideService(WorkspaceActor, owner.actor)
          )
        );
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
