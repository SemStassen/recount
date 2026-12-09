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
import { Effect, Option, Schema, Tracer } from "effect";
import { TestClock } from "effect/testing";

import { IdempotentResponses } from "#command";

import { seedUserWithWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { makeResponseCodec } from "../../src/command/idempotent-responses.ts";
import { storedResponses } from "../harness/idempotent-responses.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const createClient = (name: string) =>
  CreateClientCommand.make({ name: ClientName.make(name) });

describe(IdempotentResponses, () => {
  it.effect("traces the original push and the stored response on retry", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const { user } = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const envelope = {
        idempotencyKey: IdempotencyKey.make(generateUuid()),
        commands: [createClient("Acme")],
      } as const;

      const spans: Array<Tracer.NativeSpan> = [];

      const tracer = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options);
          spans.push(span);

          return span;
        },
      });

      const push = Effect.gen(function* () {
        const client = yield* appRpcClientAs(user);

        return yield* client["sync/push"](envelope, inWorkspace(workspace.id));
      }).pipe(Effect.scoped, Effect.provideService(Tracer.Tracer, tracer));

      const first = yield* push;
      const retry = yield* push;

      expect(first._tag).toBe("Applied");
      expect(retry).toStrictEqual(first);

      const dispatches = spans.filter(
        ({ name }) => name === "WorkspaceCommandDispatcher.dispatchSyncGroup"
      );

      expect(
        dispatches.map(({ attributes }) => ({
          idempotencyKey: attributes.get("idempotencyKey"),
          commandTags: attributes.get("commandTags"),
          returnedStoredResponse: attributes.get("returnedStoredResponse"),
        }))
      ).toStrictEqual([
        {
          idempotencyKey: envelope.idempotencyKey,
          commandTags: [envelope.commands[0]._tag],
          returnedStoredResponse: false,
        },
        {
          idempotencyKey: envelope.idempotencyKey,
          commandTags: [envelope.commands[0]._tag],
          returnedStoredResponse: true,
        },
      ]);
      expect(
        spans.filter(
          ({ name }) => name === "WorkspaceCommandDispatcher.applySync"
        )
      ).toHaveLength(1);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps the idempotency keys of each Workspace apart", () =>
    Effect.gen(function* () {
      const [first, second] = yield* Effect.all([
        seedWorkspace(),
        seedWorkspace(),
      ]);

      const [firstOwner, secondOwner] = yield* Effect.all([
        seedUserWithWorkspaceMember({ workspace: first, role: "owner" }),
        seedUserWithWorkspaceMember({ workspace: second, role: "owner" }),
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
    "refuses expired Push keys without applying again and returns stored responses for unexpired keys",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMember({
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

        const freshRetry = yield* client["sync/push"](
          { idempotencyKey: freshKey, commands: [createClient("Fresh")] },
          inWorkspace(workspace.id)
        );

        expect(freshRetry).toStrictEqual(freshFirst);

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
    "reads stored responses with additive schemas in both directions across a rolling deploy",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMember({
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
          color: Schema.String.pipe(
            Schema.withDecodingDefaultKey(Effect.succeed("#ffffff"))
          ),
          summary: Schema.optionalKey(Schema.String),
        });

        const codecV1 = makeResponseCodec(ResultV1);
        const codecV2 = makeResponseCodec(ResultV2);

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
