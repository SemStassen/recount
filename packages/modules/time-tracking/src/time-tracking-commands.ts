import { ProjectId, TrackedTimeId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";
import { Model } from "effect/unstable/schema";

import {
  ExpectedTimeEntryError,
  TimerAlreadyRunningError,
} from "./time-tracking-errors";
import type {
  TrackedTimeAlreadyExistsError,
  TrackedTimeNotFoundError,
  StopBeforeStartError,
} from "./time-tracking-errors";
import { TimeTrackingRepository } from "./time-tracking-repository.service";
import { TimeEntry, Timer, TrackedTime } from "./tracked-time";
import type { TrackedTimeScope } from "./tracked-time";

const ProjectAssignment = Schema.NullOr(ProjectId);

export const StartTimer = {
  Input: Schema.Struct({
    trackedTimeId: Schema.optionalKey(TrackedTimeId),
    projectId: Schema.optionalKey(ProjectAssignment),
    startedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: Schema.Struct({
    trackedTimeId: Model.UuidV7WithGenerate(TrackedTimeId),
    projectId: ProjectAssignment.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    startedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  }),
} as const;

export const StopTimer = {
  Input: Schema.Struct({
    trackedTimeId: TrackedTimeId,
    stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
  }),
  Command: Schema.Struct({
    trackedTimeId: TrackedTimeId,
    stoppedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  }),
} as const;

export const CreateTimeEntry = {
  Input: Schema.Struct({
    trackedTimeId: Schema.optionalKey(TrackedTimeId),
    projectId: Schema.optionalKey(ProjectAssignment),
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
  Command: Schema.Struct({
    trackedTimeId: Model.UuidV7WithGenerate(TrackedTimeId),
    projectId: ProjectAssignment.pipe(
      Schema.withConstructorDefault(Effect.succeed(null))
    ),
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
} as const;

export const UpdateTimeEntry = {
  Command: Schema.Struct({
    trackedTimeId: TrackedTimeId,
    patch: Schema.Struct({
      projectId: Schema.optionalKey(ProjectAssignment),
      startedAt: Schema.optionalKey(Schema.DateTimeUtc),
      stoppedAt: Schema.optionalKey(Schema.DateTimeUtc),
    }),
  }),
} as const;

export const DeleteTimeEntry = {
  Command: Schema.Struct({ trackedTimeId: TrackedTimeId }),
} as const;

interface TimeTrackingCommandsShape {
  readonly delete: (params: {
    readonly scope: TrackedTimeScope;
    readonly command: typeof DeleteTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    ExpectedTimeEntryError | TrackedTimeNotFoundError | RepositoryError
  >;
  readonly create: (params: {
    readonly scope: TrackedTimeScope;
    readonly command: typeof CreateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    StopBeforeStartError | TrackedTimeAlreadyExistsError | RepositoryError
  >;
  readonly start: (params: {
    readonly scope: TrackedTimeScope;
    readonly command: typeof StartTimer.Command.Type;
  }) => Effect.Effect<
    Timer,
    TrackedTimeAlreadyExistsError | TimerAlreadyRunningError | RepositoryError
  >;
  readonly stop: (params: {
    readonly scope: TrackedTimeScope;
    readonly command: typeof StopTimer.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    StopBeforeStartError | TrackedTimeNotFoundError | RepositoryError
  >;
  readonly update: (params: {
    readonly scope: TrackedTimeScope;
    readonly command: typeof UpdateTimeEntry.Command.Type;
  }) => Effect.Effect<
    TimeEntry,
    | ExpectedTimeEntryError
    | StopBeforeStartError
    | TrackedTimeNotFoundError
    | RepositoryError
  >;
}

export class TimeTrackingCommands extends Context.Service<
  TimeTrackingCommands,
  TimeTrackingCommandsShape
>()("@recount/time-tracking/TimeTrackingCommands") {
  static readonly make = Effect.gen(function* () {
    const repository = yield* TimeTrackingRepository;

    return TimeTrackingCommands.of({
      delete: ({ scope, command }) =>
        Effect.gen(function* () {
          const trackedTime = yield* repository.get({
            scope,
            trackedTimeId: command.trackedTimeId,
          });
          if (TrackedTime.isTimer(trackedTime)) {
            return yield* Effect.fail(
              new ExpectedTimeEntryError({
                trackedTimeId: command.trackedTimeId,
              })
            );
          }
          return yield* repository.deleteTimeEntry({
            scope,
            trackedTimeId: command.trackedTimeId,
          });
        }),
      create: ({ scope, command }) =>
        Effect.gen(function* () {
          const timeEntry = yield* TimeEntry.create({
            id: command.trackedTimeId,
            workspaceId: scope.workspaceId,
            workspaceMemberId: scope.workspaceMemberId,
            projectId: command.projectId,
            startedAt: command.startedAt,
            stoppedAt: command.stoppedAt,
          });
          return yield* repository.insertTimeEntry({
            scope,
            timeEntry,
          });
        }),
      start: ({ scope, command }) =>
        Effect.gen(function* () {
          const running = yield* repository.findRunning({
            scope,
          });
          if (Option.isSome(running)) {
            return yield* Effect.fail(
              new TimerAlreadyRunningError({
                workspaceMemberId: scope.workspaceMemberId,
                runningTrackedTimeId: running.value.id,
              })
            );
          }
          return yield* repository.insertTimer({
            scope,
            timer: Timer.make({
              id: command.trackedTimeId,
              workspaceId: scope.workspaceId,
              workspaceMemberId: scope.workspaceMemberId,
              projectId: command.projectId,
              startedAt: command.startedAt,
            }),
          });
        }),
      stop: ({ scope, command }) =>
        Effect.gen(function* () {
          const trackedTime = yield* repository.get({
            scope,
            trackedTimeId: command.trackedTimeId,
          });
          if (TrackedTime.isTimeEntry(trackedTime)) {
            return trackedTime;
          }
          const timeEntry = yield* TimeEntry.complete(
            trackedTime,
            command.stoppedAt
          );
          return yield* repository.completeTimer({
            scope,
            timeEntry,
          });
        }),
      update: ({ scope, command }) =>
        Effect.gen(function* () {
          const trackedTime = yield* repository.get({
            scope,
            trackedTimeId: command.trackedTimeId,
          });
          if (TrackedTime.isTimer(trackedTime)) {
            return yield* Effect.fail(
              new ExpectedTimeEntryError({
                trackedTimeId: command.trackedTimeId,
              })
            );
          }
          if (
            Object.values(command.patch).every((value) => value === undefined)
          ) {
            return trackedTime;
          }
          const patch = TimeEntry.patch.make(command.patch);
          yield* TimeEntry.correct(trackedTime, patch);
          return yield* repository.updateTimeEntry({
            scope,
            trackedTimeId: command.trackedTimeId,
            patch,
          });
        }),
    });
  });

  static readonly layer = Layer.effect(
    TimeTrackingCommands,
    TimeTrackingCommands.make
  );
}
