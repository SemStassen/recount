import { assert, describe, it } from "@effect/vitest";
import { TimeRecordId } from "@recount/core";
import { ProjectNotFoundError } from "@recount/project";
import type {
  CreateTimeEntry,
  StartTimer,
  StopTimer,
} from "@recount/time-tracking";
import {
  TimeEntry,
  TimeRecord,
  TimeRecordNotFoundError,
  Timer,
} from "@recount/time-tracking";
import {
  makeTimeTrackingFixtures,
  timeTrackingCommandsContract,
  timeTrackingRepositoryContract,
} from "@recount/time-tracking/testing";
import {
  DateTime,
  Deferred,
  Effect,
  Fiber,
  Layer,
  Option,
  Ref,
  Result,
  Schema,
  Stream,
} from "effect";
import * as TestClock from "effect/testing/TestClock";

import * as TimeTrackingClient from "./time-tracking-client-runtime";
import { makeTimeTrackingRepository } from "./time-tracking-client-state";

const {
  workspaceId,
  workspaceMemberId,
  otherWorkspaceId,
  otherWorkspaceMemberId,
  timeRecordId,
  secondTimeRecordId,
  projectId,
  scope,
} = makeTimeTrackingFixtures();
const startedAt = DateTime.makeUnsafe("2026-07-20T09:00:00Z");
const stoppedAt = DateTime.makeUnsafe("2026-07-20T10:00:00Z");

const makeTimer = (id = timeRecordId) =>
  Timer.start(
    { workspaceId, workspaceMemberId },
    { id, projectId: null, startedAt }
  );

const makeTimeEntry = (
  id = timeRecordId,
  overrides: Partial<Omit<TimeEntry.Type, "_tag" | "id">> = {}
) => {
  const fields = {
    id,
    workspaceId,
    workspaceMemberId,
    projectId: null,
    startedAt,
    stoppedAt,
    ...overrides,
  };
  return TimeEntry.Schema.make(fields);
};

const timerFromStart = (command: typeof StartTimer.Command.Type) =>
  Timer.start(scope, command);

const stopTimer = (running: Timer.Type, stop: TimeEntry.Type["stoppedAt"]) =>
  TimeEntry.Schema.make({
    id: running.id,
    workspaceId: running.workspaceId,
    workspaceMemberId: running.workspaceMemberId,
    projectId: running.projectId,
    startedAt: running.startedAt,
    stoppedAt: stop,
  });

const transportLayer = (
  overrides: Partial<TimeTrackingClient.Transport["Service"]> = {}
) =>
  Layer.succeed(
    TimeTrackingClient.Transport,
    TimeTrackingClient.Transport.of({
      startTimer: () => Effect.die("Unexpected timer start"),
      stopTimer: () => Effect.die("Unexpected timer stop"),
      createTimeEntry: () => Effect.die("Unexpected time entry create"),
      updateTimeEntry: () => Effect.die("Unexpected time entry update"),
      deleteTimeEntry: () => Effect.die("Unexpected time entry delete"),
      ...overrides,
    })
  );

describe("time tracking client runtime", () => {
  it.effect("rejects an invalid initial Time Entry", () =>
    Effect.gen(function* () {
      const invalid = makeTimeEntry();
      Object.defineProperty(invalid, "stoppedAt", {
        value: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
      });
      const result = yield* TimeTrackingClient.make(scope, [invalid]).pipe(
        Effect.provide(transportLayer()),
        Effect.result
      );

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.isTrue(Schema.isSchemaError(result.failure));
      }
    })
  );

  it.effect(
    "materializes one stable Timer command before transport and predicts it immediately",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(DateTime.toEpochMillis(startedAt));
        const gate = yield* Deferred.make<boolean>();
        let delivered: typeof StartTimer.Command.Type | undefined;
        const layer = TimeTrackingClient.layer(scope).pipe(
          Layer.provide(
            transportLayer({
              startTimer: (command) => {
                delivered = command;
                return Deferred.await(gate).pipe(
                  Effect.as(timerFromStart(command))
                );
              },
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const request = yield* client.startTimer({}).pipe(Effect.forkChild);
          yield* Effect.yieldNow;

          const optimistic: Option.Option<Timer.Type> = yield* client.timer;
          assert.isTrue(Option.isSome(optimistic));
          assert.isDefined(delivered);
          if (Option.isSome(optimistic) && delivered !== undefined) {
            assert.isTrue(Schema.is(TimeRecordId)(delivered.id));
            assert.strictEqual(optimistic.value.id, delivered.id);
            assert.strictEqual(optimistic.value._tag, "Timer");
            assert.isFalse("stoppedAt" in optimistic.value);
            assert.deepStrictEqual(optimistic.value.startedAt, startedAt);
            assert.deepStrictEqual(delivered.startedAt, startedAt);
          }

          yield* Deferred.succeed(gate, true);
          const accepted = yield* Fiber.join(request);
          assert.strictEqual(accepted.id, delivered?.id);
          assert.strictEqual(accepted._tag, "Timer");
          assert.isFalse("stoppedAt" in accepted);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect("materializes stable stop and create fields before transport", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(DateTime.toEpochMillis(stoppedAt));
      const running = makeTimer();
      let deliveredStop: typeof StopTimer.Command.Type | undefined;
      let deliveredCreate: typeof CreateTimeEntry.Command.Type | undefined;
      const layer = TimeTrackingClient.layer(scope, [running]).pipe(
        Layer.provide(
          transportLayer({
            stopTimer: (command) => {
              deliveredStop = command;
              return Effect.succeed(stopTimer(running, command.stoppedAt));
            },
            createTimeEntry: (command) => {
              deliveredCreate = command;
              return Effect.succeed(
                makeTimeEntry(command.id, {
                  projectId: command.projectId ?? null,
                  startedAt: command.startedAt,
                  stoppedAt: command.stoppedAt,
                })
              );
            },
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const stopped = yield* client.stopTimer({ timeRecordId });
        const created = yield* client.createTimeEntry({ startedAt, stoppedAt });

        assert.isDefined(deliveredStop);
        assert.isDefined(deliveredCreate);
        if (deliveredStop !== undefined && deliveredCreate !== undefined) {
          assert.deepStrictEqual(deliveredStop.stoppedAt, stoppedAt);
          assert.deepStrictEqual(stopped.stoppedAt, deliveredStop.stoppedAt);
          assert.isTrue(Schema.is(TimeRecordId)(deliveredCreate.id));
          assert.strictEqual(created.id, deliveredCreate.id);
        }
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("rejects invalid creation intent before transport", () =>
    Effect.gen(function* () {
      const deliveries = yield* Ref.make(0);
      const layer = TimeTrackingClient.layer(scope).pipe(
        Layer.provide(
          transportLayer({
            createTimeEntry: () =>
              Ref.update(deliveries, (count) => count + 1).pipe(
                Effect.as(makeTimeEntry())
              ),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const result = yield* client
          .createTimeEntry({
            timeRecordId,
            startedAt,
            stoppedAt: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
          })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.isTrue(Schema.isSchemaError(result.failure));
        }
        assert.strictEqual(yield* Ref.get(deliveries), 0);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect(
    "stops a Timer without changing identity and delivers repeats",
    () =>
      Effect.gen(function* () {
        const deliveries = yield* Ref.make(0);
        const running = makeTimer();
        const layer = TimeTrackingClient.layer(scope, [running]).pipe(
          Layer.provide(
            transportLayer({
              stopTimer: (command) =>
                Ref.update(deliveries, (count) => count + 1).pipe(
                  Effect.as(stopTimer(running, command.stoppedAt))
                ),
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const first = yield* client.stopTimer({ timeRecordId, stoppedAt });
          const repeated = yield* client.stopTimer({
            timeRecordId,
            stoppedAt: DateTime.makeUnsafe("2026-07-20T11:00:00Z"),
          });

          assert.strictEqual(first.id, running.id);
          assert.strictEqual(first._tag, "TimeEntry");
          assert.isTrue(TimeRecord.isTimeEntry(first));
          assert.strictEqual(repeated.id, running.id);
          assert.strictEqual(yield* Ref.get(deliveries), 2);
          assert.isTrue(Option.isNone(yield* client.timer));
          const entries: ReadonlyArray<TimeEntry.Type> =
            yield* client.timeEntries;
          assert.strictEqual(entries[0]?.id, running.id);
          assert.isTrue(entries.every(TimeRecord.isTimeEntry));
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect("projects create, update, and delete before delivery", () =>
    Effect.gen(function* () {
      const createGate = yield* Deferred.make<boolean>();
      const updateGate = yield* Deferred.make<boolean>();
      const deleteGate = yield* Deferred.make<boolean>();
      const created = makeTimeEntry();
      const updated = makeTimeEntry(created.id, { projectId });
      const layer = TimeTrackingClient.layer(scope).pipe(
        Layer.provide(
          transportLayer({
            createTimeEntry: () =>
              Deferred.await(createGate).pipe(Effect.as(created)),
            updateTimeEntry: () =>
              Deferred.await(updateGate).pipe(Effect.as(updated)),
            deleteTimeEntry: () =>
              Deferred.await(deleteGate).pipe(Effect.as(updated)),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const create = yield* client
          .createTimeEntry({ id: timeRecordId, startedAt, stoppedAt })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;
        assert.strictEqual((yield* client.timeEntries)[0]?.id, timeRecordId);
        yield* Deferred.succeed(createGate, true);
        yield* Fiber.join(create);

        const update = yield* client
          .updateTimeEntry({ timeRecordId, patch: { projectId } })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;
        assert.strictEqual(
          (yield* client.timeEntries)[0]?.projectId,
          projectId
        );
        yield* Deferred.succeed(updateGate, true);
        yield* Fiber.join(update);

        const deletion = yield* client
          .deleteTimeEntry({ timeRecordId })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;
        assert.deepStrictEqual(yield* client.timeRecords, []);
        yield* Deferred.succeed(deleteGate, true);
        assert.strictEqual((yield* Fiber.join(deletion)).id, timeRecordId);
        assert.deepStrictEqual(yield* client.timeRecords, []);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("rolls back optimistic state after transport failures", () => {
    const initial = makeTimeEntry();
    const layer = TimeTrackingClient.layer(scope, [initial]).pipe(
      Layer.provide(
        transportLayer({
          createTimeEntry: () =>
            Effect.fail(
              new TimeTrackingClient.TransportError({ cause: "offline" })
            ),
          updateTimeEntry: () =>
            Effect.fail(
              new TimeTrackingClient.TransportError({ cause: "rejected" })
            ),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* TimeTrackingClient.Runtime;
      const create = yield* client
        .createTimeEntry({
          id: secondTimeRecordId,
          startedAt,
          stoppedAt,
        })
        .pipe(Effect.result);
      const update = yield* client
        .updateTimeEntry({ timeRecordId, patch: { projectId } })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(create));
      assert.isTrue(Result.isFailure(update));
      if (Result.isFailure(update)) {
        assert.instanceOf(update.failure, TimeTrackingClient.TransportError);
      }
      assert.deepStrictEqual(yield* client.timeRecords, [initial]);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "preserves authoritative Time Records after a typed Project Assignment rejection",
    () => {
      const initial = makeTimeEntry();
      const other = makeTimeEntry(secondTimeRecordId);
      const layer = TimeTrackingClient.layer(scope, [initial, other]).pipe(
        Layer.provide(
          transportLayer({
            updateTimeEntry: () =>
              Effect.fail(new ProjectNotFoundError({ projectId })),
          })
        )
      );

      return Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const result = yield* client
          .updateTimeEntry({ timeRecordId, patch: { projectId } })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, ProjectNotFoundError);
        }
        assert.deepStrictEqual(yield* client.timeRecords, [initial, other]);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect(
    "delivers a start when a stale local Timer blocks prediction",
    () => {
      const stale = makeTimer();
      const accepted = makeTimer(secondTimeRecordId);
      const layer = TimeTrackingClient.layer(scope, [stale]).pipe(
        Layer.provide(
          transportLayer({ startTimer: () => Effect.succeed(accepted) })
        )
      );

      return Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const result = yield* client.startTimer({
          id: secondTimeRecordId,
          startedAt,
        });

        assert.deepStrictEqual(result, accepted);
        assert.deepStrictEqual(yield* client.timeRecords, [accepted]);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect(
    "preserves an authoritative row when a pending create replays with the same ID",
    () =>
      Effect.gen(function* () {
        const startGate = yield* Deferred.make<boolean>();
        const createGate = yield* Deferred.make<boolean>();
        const deliveredCreates = yield* Ref.make(0);
        const stale = makeTimer(secondTimeRecordId);
        const acceptedStart = makeTimer();
        const acceptedCreate = makeTimeEntry(timeRecordId, { projectId });
        const layer = TimeTrackingClient.layer(scope, [stale]).pipe(
          Layer.provide(
            transportLayer({
              startTimer: () =>
                Deferred.await(startGate).pipe(Effect.as(acceptedStart)),
              createTimeEntry: () =>
                Ref.update(deliveredCreates, (count) => count + 1).pipe(
                  Effect.andThen(Deferred.await(createGate)),
                  Effect.as(acceptedCreate)
                ),
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const start = yield* client
            .startTimer({ id: timeRecordId, startedAt })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const create = yield* client
            .createTimeEntry({ id: timeRecordId, startedAt, stoppedAt })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;

          assert.deepStrictEqual(yield* client.timeRecords, [
            stale,
            makeTimeEntry(),
          ]);
          yield* Deferred.succeed(startGate, true);
          assert.deepStrictEqual(yield* Fiber.join(start), acceptedStart);
          yield* Effect.yieldNow;

          assert.deepStrictEqual(yield* client.timeRecords, [acceptedStart]);
          assert.strictEqual(yield* Ref.get(deliveredCreates), 1);

          yield* Deferred.succeed(createGate, true);
          assert.deepStrictEqual(yield* Fiber.join(create), acceptedCreate);
          assert.deepStrictEqual(yield* client.timeRecords, [acceptedCreate]);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect("delivers a second start rejected by projected Timer state", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const delivered = yield* Ref.make<ReadonlyArray<TimeRecord.Type["id"]>>(
        []
      );
      const layer = TimeTrackingClient.layer(scope).pipe(
        Layer.provide(
          transportLayer({
            startTimer: (command) =>
              Ref.update(delivered, (ids) => [...ids, command.id]).pipe(
                Effect.andThen(
                  command.id === timeRecordId
                    ? Deferred.await(gate)
                    : Effect.void
                ),
                Effect.as(timerFromStart(command))
              ),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const first = yield* client
          .startTimer({ id: timeRecordId, startedAt })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;
        const second = yield* client
          .startTimer({ id: secondTimeRecordId, startedAt })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;

        assert.strictEqual(
          Option.getOrThrow(yield* client.timer).id,
          timeRecordId
        );
        assert.deepStrictEqual(yield* Ref.get(delivered), [timeRecordId]);
        yield* Deferred.succeed(gate, true);
        yield* Fiber.join(first);
        yield* Fiber.join(second);
        assert.deepStrictEqual(yield* Ref.get(delivered), [
          timeRecordId,
          secondTimeRecordId,
        ]);
        assert.strictEqual(
          Option.getOrThrow(yield* client.timer).id,
          secondTimeRecordId
        );
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("rejects authoritative ownership mismatches", () => {
    const local = makeTimer();
    const foreign = Timer.start(
      {
        workspaceId: otherWorkspaceId,
        workspaceMemberId: local.workspaceMemberId,
      },
      local
    );
    const layer = TimeTrackingClient.layer(scope).pipe(
      Layer.provide(
        transportLayer({
          startTimer: () => Effect.succeed(foreign),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* TimeTrackingClient.Runtime;
      const ownership = yield* client
        .startTimer({ id: timeRecordId, startedAt })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(ownership));
      if (Result.isFailure(ownership)) {
        assert.instanceOf(ownership.failure, TimeTrackingClient.TransportError);
      }
      assert.deepStrictEqual(yield* client.timeRecords, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "maps an impossible authoritative Time Entry to TransportError",
    () => {
      const initial = makeTimeEntry();
      const invalid = makeTimeEntry();
      Object.defineProperty(invalid, "stoppedAt", {
        value: DateTime.makeUnsafe("2026-07-20T08:59:59Z"),
      });
      const layer = TimeTrackingClient.layer(scope, [initial]).pipe(
        Layer.provide(
          transportLayer({ updateTimeEntry: () => Effect.succeed(invalid) })
        )
      );

      return Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const result = yield* client
          .updateTimeEntry({ timeRecordId, patch: { projectId } })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, TimeTrackingClient.TransportError);
        }
        assert.deepStrictEqual(yield* client.timeRecords, [initial]);
      }).pipe(Effect.provide(layer));
    }
  );

  it.effect(
    "predicts serial requests immediately and cleans interrupted writes",
    () =>
      Effect.gen(function* () {
        const gate = yield* Deferred.make<boolean>();
        const delivered = yield* Ref.make<ReadonlyArray<TimeRecord.Type["id"]>>(
          []
        );
        const layer = TimeTrackingClient.layer(scope).pipe(
          Layer.provide(
            transportLayer({
              createTimeEntry: (command) =>
                Ref.update(delivered, (ids) => [...ids, command.id]).pipe(
                  Effect.andThen(Deferred.await(gate)),
                  Effect.as(makeTimeEntry(command.id))
                ),
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const first = yield* client
            .createTimeEntry({ id: timeRecordId, startedAt, stoppedAt })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const second = yield* client
            .createTimeEntry({
              id: secondTimeRecordId,
              startedAt,
              stoppedAt,
            })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;

          assert.deepStrictEqual(
            (yield* client.timeEntries).map((item) => item.id),
            [timeRecordId, secondTimeRecordId]
          );
          assert.deepStrictEqual(yield* Ref.get(delivered), [timeRecordId]);
          yield* Fiber.interrupt(second);
          assert.deepStrictEqual(
            (yield* client.timeEntries).map((item) => item.id),
            [timeRecordId]
          );
          yield* Deferred.succeed(gate, true);
          yield* Fiber.join(first);
          assert.deepStrictEqual(yield* Ref.get(delivered), [timeRecordId]);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect("reprojects later writes after an earlier rejection", () =>
    Effect.gen(function* () {
      const firstGate = yield* Deferred.make<boolean>();
      const secondGate = yield* Deferred.make<boolean>();
      const initial = makeTimeEntry();
      const updatedStart = DateTime.makeUnsafe("2026-07-20T09:15:00Z");
      const accepted = makeTimeEntry(timeRecordId, {
        startedAt: updatedStart,
      });
      const layer = TimeTrackingClient.layer(scope, [initial]).pipe(
        Layer.provide(
          transportLayer({
            updateTimeEntry: (command) =>
              command.patch.projectId === projectId
                ? Deferred.await(firstGate).pipe(
                    Effect.andThen(
                      Effect.fail(
                        new TimeTrackingClient.TransportError({
                          cause: "rejected",
                        })
                      )
                    )
                  )
                : Deferred.await(secondGate).pipe(Effect.as(accepted)),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* TimeTrackingClient.Runtime;
        const first = yield* client
          .updateTimeEntry({ timeRecordId, patch: { projectId } })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;
        const second = yield* client
          .updateTimeEntry({
            timeRecordId,
            patch: { startedAt: updatedStart },
          })
          .pipe(Effect.forkChild);
        yield* Effect.yieldNow;

        assert.strictEqual(
          (yield* client.timeEntries)[0]?.projectId,
          projectId
        );
        assert.deepStrictEqual(
          (yield* client.timeEntries)[0]?.startedAt,
          updatedStart
        );
        yield* Deferred.succeed(firstGate, true);
        assert.isTrue(
          Result.isFailure(yield* Fiber.join(first).pipe(Effect.result))
        );
        yield* Effect.yieldNow;
        assert.isNull((yield* client.timeEntries)[0]?.projectId);
        assert.deepStrictEqual(
          (yield* client.timeEntries)[0]?.startedAt,
          updatedStart
        );
        yield* Deferred.succeed(secondGate, true);
        assert.deepStrictEqual(yield* Fiber.join(second), accepted);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect(
    "does not project a second Timer when a preceding stop is rejected",
    () =>
      Effect.gen(function* () {
        const stopGate = yield* Deferred.make<boolean>();
        const startGate = yield* Deferred.make<boolean>();
        const running = makeTimer();
        const acceptedStart = makeTimer(secondTimeRecordId);
        const layer = TimeTrackingClient.layer(scope, [running]).pipe(
          Layer.provide(
            transportLayer({
              stopTimer: () =>
                Deferred.await(stopGate).pipe(
                  Effect.andThen(
                    Effect.fail(
                      new TimeTrackingClient.TransportError({
                        cause: "rejected",
                      })
                    )
                  )
                ),
              startTimer: () =>
                Deferred.await(startGate).pipe(Effect.as(acceptedStart)),
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const stop = yield* client
            .stopTimer({ timeRecordId, stoppedAt })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const start = yield* client
            .startTimer({
              id: secondTimeRecordId,
              startedAt: stoppedAt,
            })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;

          assert.strictEqual((yield* client.timeEntries)[0]?.id, timeRecordId);
          assert.strictEqual(
            Option.getOrThrow(yield* client.timer).id,
            secondTimeRecordId
          );

          yield* Deferred.succeed(stopGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(stop).pipe(Effect.result))
          );
          yield* Effect.yieldNow;
          assert.deepStrictEqual(yield* client.timeRecords, [running]);

          yield* Deferred.succeed(startGate, true);
          assert.deepStrictEqual(yield* Fiber.join(start), acceptedStart);
          assert.deepStrictEqual(yield* client.timeRecords, [acceptedStart]);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect(
    "does not apply a pending Time Entry update after its preceding stop is rejected",
    () =>
      Effect.gen(function* () {
        const stopGate = yield* Deferred.make<boolean>();
        const updateGate = yield* Deferred.make<boolean>();
        const running = makeTimer();
        const layer = TimeTrackingClient.layer(scope, [running]).pipe(
          Layer.provide(
            transportLayer({
              stopTimer: () =>
                Deferred.await(stopGate).pipe(
                  Effect.andThen(
                    Effect.fail(
                      new TimeTrackingClient.TransportError({
                        cause: "rejected",
                      })
                    )
                  )
                ),
              updateTimeEntry: () =>
                Deferred.await(updateGate).pipe(
                  Effect.andThen(
                    Effect.fail(
                      new TimeTrackingClient.TransportError({
                        cause: "rejected",
                      })
                    )
                  )
                ),
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const stop = yield* client
            .stopTimer({ timeRecordId, stoppedAt })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const update = yield* client
            .updateTimeEntry({ timeRecordId, patch: { projectId } })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          assert.strictEqual(
            (yield* client.timeEntries)[0]?.projectId,
            projectId
          );

          yield* Deferred.succeed(stopGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(stop).pipe(Effect.result))
          );
          yield* Effect.yieldNow;
          assert.deepStrictEqual(yield* client.timeRecords, [running]);

          yield* Deferred.succeed(updateGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(update).pipe(Effect.result))
          );
          assert.deepStrictEqual(yield* client.timeRecords, [running]);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect(
    "does not apply a pending Time Entry delete after its preceding stop is rejected",
    () =>
      Effect.gen(function* () {
        const stopGate = yield* Deferred.make<boolean>();
        const deleteGate = yield* Deferred.make<boolean>();
        const running = makeTimer();
        const layer = TimeTrackingClient.layer(scope, [running]).pipe(
          Layer.provide(
            transportLayer({
              stopTimer: () =>
                Deferred.await(stopGate).pipe(
                  Effect.andThen(
                    Effect.fail(
                      new TimeTrackingClient.TransportError({
                        cause: "rejected",
                      })
                    )
                  )
                ),
              deleteTimeEntry: () =>
                Deferred.await(deleteGate).pipe(
                  Effect.andThen(
                    Effect.fail(
                      new TimeTrackingClient.TransportError({
                        cause: "rejected",
                      })
                    )
                  )
                ),
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const stop = yield* client
            .stopTimer({ timeRecordId, stoppedAt })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const deletion = yield* client
            .deleteTimeEntry({ timeRecordId })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          assert.deepStrictEqual(yield* client.timeRecords, []);

          yield* Deferred.succeed(stopGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(stop).pipe(Effect.result))
          );
          yield* Effect.yieldNow;
          assert.deepStrictEqual(yield* client.timeRecords, [running]);

          yield* Deferred.succeed(deleteGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(deletion).pipe(Effect.result))
          );
          assert.deepStrictEqual(yield* client.timeRecords, [running]);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect(
    "skips an invalid rebased update and continues later projection",
    () =>
      Effect.gen(function* () {
        const firstGate = yield* Deferred.make<boolean>();
        const secondGate = yield* Deferred.make<boolean>();
        const thirdGate = yield* Deferred.make<boolean>();
        const initial = makeTimeEntry();
        const laterStartedAt = DateTime.makeUnsafe("2026-07-20T11:00:00Z");
        const laterStoppedAt = DateTime.makeUnsafe("2026-07-20T12:00:00Z");
        const layer = TimeTrackingClient.layer(scope, [initial]).pipe(
          Layer.provide(
            transportLayer({
              updateTimeEntry: (command) => {
                let gate = thirdGate;
                if (command.patch.stoppedAt === laterStoppedAt) {
                  gate = firstGate;
                } else if (command.patch.startedAt === laterStartedAt) {
                  gate = secondGate;
                }
                return Deferred.await(gate).pipe(
                  Effect.andThen(
                    Effect.fail(
                      new TimeTrackingClient.TransportError({
                        cause: "rejected",
                      })
                    )
                  )
                );
              },
            })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          const first = yield* client
            .updateTimeEntry({
              timeRecordId,
              patch: { stoppedAt: laterStoppedAt },
            })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const second = yield* client
            .updateTimeEntry({
              timeRecordId,
              patch: { startedAt: laterStartedAt },
            })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          const third = yield* client
            .updateTimeEntry({
              timeRecordId,
              patch: { projectId },
            })
            .pipe(Effect.forkChild);
          yield* Effect.yieldNow;
          assert.deepStrictEqual(
            (yield* client.timeEntries)[0]?.startedAt,
            laterStartedAt
          );
          assert.deepStrictEqual(
            (yield* client.timeEntries)[0]?.stoppedAt,
            laterStoppedAt
          );
          assert.strictEqual(
            (yield* client.timeEntries)[0]?.projectId,
            projectId
          );

          yield* Deferred.succeed(firstGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(first).pipe(Effect.result))
          );
          yield* Effect.yieldNow;
          assert.deepStrictEqual(yield* client.timeRecords, [
            makeTimeEntry(timeRecordId, { projectId }),
          ]);

          yield* Deferred.succeed(secondGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(second).pipe(Effect.result))
          );
          assert.deepStrictEqual(yield* client.timeRecords, [
            makeTimeEntry(timeRecordId, { projectId }),
          ]);

          yield* Deferred.succeed(thirdGate, true);
          assert.isTrue(
            Result.isFailure(yield* Fiber.join(third).pipe(Effect.result))
          );
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect("removes stale authoritative state after typed not-found", () => {
    const initial = makeTimeEntry();
    const layer = TimeTrackingClient.layer(scope, [initial]).pipe(
      Layer.provide(
        transportLayer({
          updateTimeEntry: () =>
            Effect.fail(new TimeRecordNotFoundError({ timeRecordId })),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* TimeTrackingClient.Runtime;
      const result = yield* client
        .updateTimeEntry({ timeRecordId, patch: { projectId } })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      assert.deepStrictEqual(yield* client.timeRecords, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "filters seed records to exact ownership and publishes view changes",
    () =>
      Effect.gen(function* () {
        const local = makeTimeEntry(secondTimeRecordId);
        const foreignMember = makeTimeEntry(local.id, {
          workspaceId: local.workspaceId,
          workspaceMemberId: otherWorkspaceMemberId,
          projectId: local.projectId,
          startedAt: local.startedAt,
          stoppedAt: local.stoppedAt,
        });
        const accepted = makeTimer();
        const layer = TimeTrackingClient.layer(scope, [foreignMember]).pipe(
          Layer.provide(
            transportLayer({ startTimer: () => Effect.succeed(accepted) })
          )
        );

        return yield* Effect.gen(function* () {
          const client = yield* TimeTrackingClient.Runtime;
          assert.deepStrictEqual(yield* client.timeRecords, []);
          const observed = yield* client.timeRecordChanges.pipe(
            Stream.filter((records) => records.length > 0),
            Stream.runHead,
            Effect.forkChild
          );
          yield* client.startTimer({ id: timeRecordId, startedAt });
          const change = yield* Fiber.join(observed);
          assert.isTrue(Option.isSome(change));
          if (Option.isSome(change)) {
            assert.strictEqual(change.value[0]?.id, timeRecordId);
          }
        }).pipe(Effect.provide(layer));
      })
  );
});

const makeContractHarness = (initial: ReadonlyArray<TimeRecord.Type>) =>
  Effect.gen(function* () {
    return yield* makeTimeTrackingRepository(initial);
  });

timeTrackingRepositoryContract("client in-memory adapter", makeContractHarness);
timeTrackingCommandsContract("client in-memory adapter", makeContractHarness);
