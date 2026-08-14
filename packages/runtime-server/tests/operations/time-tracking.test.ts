import { assert, describe, it } from "@effect/vitest";
import {
  Authorization,
  AuthorizationDeniedError,
  Permissions,
} from "@recount/authorization";
import { Database } from "@recount/db";
import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { WorkspaceContext } from "@recount/protocol";
import {
  startTimer,
  createTimeEntry,
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeTrackingCommands,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import type { TimeRecordScope } from "@recount/time-tracking";
import { DateTime, Effect, Layer, Ref, Result, Schema } from "effect";

import { TimeTrackingOperations } from "../../src/operations/time-tracking.ts";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-600000000001");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-600000000002"
);
const scope = { workspaceId, workspaceMemberId };
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-600000000003");
const timeRecordId = decode(TimeRecordId)(
  "01890f47-7c00-7000-8000-600000000004"
);
const secondTimeRecordId = decode(TimeRecordId)(
  "01890f47-7c00-7000-8000-600000000005"
);
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");

interface Delegation {
  readonly operation: "create" | "delete" | "start" | "stop" | "update";
  readonly scope: TimeRecordScope;
}

const makeTimer = (params: {
  readonly id: TimeRecordId;
  readonly projectId: ProjectId | null;
}) =>
  startTimer(scope, {
    id: params.id,
    projectId: params.projectId,
    startedAt,
  });

const makeTimeEntry = (params: {
  readonly id: TimeRecordId;
  readonly projectId: ProjectId | null;
  readonly stoppedAt: typeof Schema.DateTimeUtc.Type;
}) =>
  createTimeEntry(
    { workspaceId, workspaceMemberId },
    {
      id: params.id,
      projectId: params.projectId,
      startedAt,
      stoppedAt: params.stoppedAt,
    }
  );

const makeFixture = ({
  denyAuthorization = false,
}: {
  readonly denyAuthorization?: boolean;
} = {}) =>
  Effect.gen(function* () {
    const events = yield* Ref.make<ReadonlyArray<string>>([]);
    const delegations = yield* Ref.make<ReadonlyArray<Delegation>>([]);
    const transactions = yield* Ref.make(0);
    const authorizations = yield* Ref.make(0);
    const record = (event: string) =>
      Ref.update(events, (current) => [...current, event]);
    const delegate = (
      operation: Delegation["operation"],
      params: Omit<Delegation, "operation">
    ) =>
      record(operation).pipe(
        Effect.andThen(
          Ref.update(delegations, (current) => [
            ...current,
            { operation, ...params },
          ])
        )
      );

    const commands = TimeTrackingCommands.of({
      startTimer: ({ scope: trustedScope, command }) =>
        delegate("start", {
          scope: trustedScope,
        }).pipe(
          Effect.as(
            makeTimer({
              id: command.id,
              projectId: command.projectId ?? null,
            })
          )
        ),
      stopTimer: ({ scope: trustedScope, command }) =>
        delegate("stop", {
          scope: trustedScope,
        }).pipe(
          Effect.andThen(
            makeTimeEntry({
              id: command.timeRecordId,
              projectId,
              stoppedAt: command.stoppedAt,
            })
          )
        ),
      createTimeEntry: ({ scope: trustedScope, command }) =>
        delegate("create", {
          scope: trustedScope,
        }).pipe(
          Effect.andThen(
            makeTimeEntry({
              id: command.id,
              projectId: command.projectId ?? null,
              stoppedAt: command.stoppedAt,
            })
          )
        ),
      updateTimeEntry: ({ scope: trustedScope, command }) =>
        delegate("update", {
          scope: trustedScope,
        }).pipe(
          Effect.andThen(
            makeTimeEntry({
              id: command.timeRecordId,
              projectId: command.patch.projectId ?? null,
              stoppedAt,
            })
          )
        ),
      deleteTimeEntry: ({ scope: trustedScope, command }) =>
        delegate("delete", {
          scope: trustedScope,
        }).pipe(
          Effect.andThen(
            makeTimeEntry({
              id: command.timeRecordId,
              projectId,
              stoppedAt,
            }).pipe(Effect.orDie)
          )
        ),
    });
    const authorization = Authorization.of({
      require: ({ permission }) =>
        Ref.update(authorizations, (count) => count + 1).pipe(
          Effect.andThen(record("authorize")),
          Effect.andThen(
            permission === Permissions.TimeTracking.ManageOwn &&
              !denyAuthorization
              ? Effect.void
              : Effect.fail(new AuthorizationDeniedError({ permission }))
          )
        ),
    });
    const database = Database.of({
      /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
      drizzle: undefined as never,
      /* oxlint-disable-next-line typescript/no-unsafe-type-assertion */
      pgPool: undefined as never,
      withTransaction: (effect) =>
        Ref.update(transactions, (count) => count + 1).pipe(
          Effect.andThen(record("transaction")),
          Effect.andThen(effect)
        ),
    });
    const dependencies = Layer.mergeAll(
      Layer.succeed(Authorization, authorization),
      Layer.succeed(TimeTrackingCommands, commands),
      Layer.succeed(Database, database)
    );
    const flowLayer = Layer.effect(
      TimeTrackingOperations,
      TimeTrackingOperations.make
    ).pipe(Layer.provide(dependencies));
    const layer = Layer.mergeAll(
      flowLayer,
      Layer.succeed(
        WorkspaceContext,
        WorkspaceContext.of({
          workspace: { id: workspaceId },
          workspaceMember: {
            id: workspaceMemberId,
            role: WorkspaceRole.make("member"),
          },
        })
      )
    );

    return {
      layer,
      events: Ref.get(events),
      delegations: Ref.get(delegations),
      transactions: Ref.get(transactions),
      authorizations: Ref.get(authorizations),
    };
  });

describe(TimeTrackingOperations, () => {
  it.effect("delegates all commands with trusted scope", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture();

      return yield* Effect.gen(function* () {
        const operations = yield* TimeTrackingOperations;
        const start = yield* StartTimer.Command.makeEffect({
          id: timeRecordId,
          projectId,
          startedAt,
        });
        const create = yield* CreateTimeEntry.Command.makeEffect({
          id: secondTimeRecordId,
          projectId,
          startedAt,
          stoppedAt,
        });
        const update = yield* UpdateTimeEntry.Command.makeEffect({
          timeRecordId: secondTimeRecordId,
          patch: { projectId },
        });
        const detach = yield* UpdateTimeEntry.Command.makeEffect({
          timeRecordId: secondTimeRecordId,
          patch: { projectId: null },
        });
        const stop = yield* StopTimer.Command.makeEffect({
          timeRecordId,
          stoppedAt,
        });
        const deletion = yield* DeleteTimeEntry.Command.makeEffect({
          timeRecordId: secondTimeRecordId,
        });

        yield* operations.startTimer(start);
        yield* operations.createTimeEntry(create);
        yield* operations.updateTimeEntry(update);
        yield* operations.updateTimeEntry(detach);
        const firstStop = yield* operations.stopTimer(stop);
        const repeatedStop = yield* operations.stopTimer(stop);
        yield* operations.deleteTimeEntry(deletion);

        assert.strictEqual(firstStop.id, repeatedStop.id);
        assert.deepStrictEqual(
          (yield* fixture.delegations).map((call) => call.operation),
          ["start", "create", "update", "update", "stop", "stop", "delete"]
        );
        for (const call of yield* fixture.delegations) {
          assert.deepStrictEqual(call.scope, scope);
        }
        assert.strictEqual(yield* fixture.transactions, 7);
        assert.strictEqual(yield* fixture.authorizations, 7);
      }).pipe(Effect.provide(fixture.layer));
    })
  );

  it.effect(
    "delegates commands with null and omitted Project assignments",
    () =>
      Effect.gen(function* () {
        const fixture = yield* makeFixture();

        return yield* Effect.gen(function* () {
          const operations = yield* TimeTrackingOperations;
          const start = yield* StartTimer.Command.makeEffect({
            id: timeRecordId,
            startedAt,
          });
          const create = yield* CreateTimeEntry.Command.makeEffect({
            id: secondTimeRecordId,
            startedAt,
            stoppedAt,
          });
          const update = yield* UpdateTimeEntry.Command.makeEffect({
            timeRecordId: secondTimeRecordId,
            patch: { startedAt },
          });
          const startWithoutAssignment = yield* StartTimer.Command.makeEffect({
            id: timeRecordId,
            projectId: null,
            startedAt,
          });
          const createWithoutAssignment =
            yield* CreateTimeEntry.Command.makeEffect({
              id: secondTimeRecordId,
              projectId: null,
              startedAt,
              stoppedAt,
            });
          const updateWithoutAssignment =
            yield* UpdateTimeEntry.Command.makeEffect({
              timeRecordId: secondTimeRecordId,
              patch: { projectId: null },
            });

          yield* operations.startTimer(start);
          yield* operations.createTimeEntry(create);
          yield* operations.updateTimeEntry(update);
          yield* operations.startTimer(startWithoutAssignment);
          yield* operations.createTimeEntry(createWithoutAssignment);
          yield* operations.updateTimeEntry(updateWithoutAssignment);

          assert.deepStrictEqual(
            (yield* fixture.delegations).map((call) => call.operation),
            ["start", "create", "update", "start", "create", "update"]
          );
        }).pipe(Effect.provide(fixture.layer));
      })
  );

  it.effect(
    "decodes, authorizes, and delegates inside the transaction in order",
    () =>
      Effect.gen(function* () {
        const fixture = yield* makeFixture();

        return yield* Effect.gen(function* () {
          const operations = yield* TimeTrackingOperations;
          const malformed = yield* operations
            .startTimer(
              /* oxlint-disable-next-line typescript/no-unsafe-type-assertion -- simulate an untyped external caller */
              {
                projectId,
              } as unknown as typeof StartTimer.Command.Encoded
            )
            .pipe(Effect.result);
          assert.isTrue(Result.isFailure(malformed));
          if (Result.isFailure(malformed)) {
            assert.isTrue(Schema.isSchemaError(malformed.failure));
          }
          assert.deepStrictEqual(yield* fixture.events, []);

          const command = yield* StartTimer.Command.makeEffect({
            id: timeRecordId,
            projectId,
            startedAt,
          });
          yield* operations.startTimer(command);
          assert.deepStrictEqual(yield* fixture.events, [
            "authorize",
            "transaction",
            "start",
          ]);
        }).pipe(Effect.provide(fixture.layer));
      })
  );

  it.effect("does not enter a transaction when authorization fails", () =>
    Effect.gen(function* () {
      const fixture = yield* makeFixture({ denyAuthorization: true });

      return yield* Effect.gen(function* () {
        const operations = yield* TimeTrackingOperations;
        const command = yield* StartTimer.Command.makeEffect({
          id: timeRecordId,
          projectId,
          startedAt,
        });
        const result = yield* operations
          .startTimer(command)
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, AuthorizationDeniedError);
        }
        assert.deepStrictEqual(yield* fixture.delegations, []);
        assert.strictEqual(yield* fixture.transactions, 0);
        assert.strictEqual(yield* fixture.authorizations, 1);
      }).pipe(Effect.provide(fixture.layer));
    })
  );
});
