import type {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/core";
import type { Project } from "@recount/project";
import { CreateProject, UpdateProject } from "@recount/project";
import type { TimeEntry, Timer } from "@recount/time-tracking";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import {
  Context,
  Deferred,
  Effect,
  Layer,
  Queue,
  Schema,
  Struct,
} from "effect";

import { ProjectClient } from "../project/project-client-runtime";
import { TimeTrackingClient } from "../time-tracking/time-tracking-client-runtime";

type ErrorOf<T> =
  T extends Effect.Effect<unknown, infer E, unknown> ? E : never;

type ProjectCreateError = ErrorOf<
  ReturnType<ProjectClient["Service"]["createProject"]>
>;
type ProjectUpdateError = ErrorOf<
  ReturnType<ProjectClient["Service"]["updateProject"]>
>;
type TimerStartError = ErrorOf<
  ReturnType<TimeTrackingClient["Service"]["startTimer"]>
>;
type TimerStopError = ErrorOf<
  ReturnType<TimeTrackingClient["Service"]["stopTimer"]>
>;
type TimeEntryCreateError = ErrorOf<
  ReturnType<TimeTrackingClient["Service"]["createTimeEntry"]>
>;
type TimeEntryUpdateError = ErrorOf<
  ReturnType<TimeTrackingClient["Service"]["updateTimeEntry"]>
>;
type TimeEntryDeleteError = ErrorOf<
  ReturnType<TimeTrackingClient["Service"]["deleteTimeEntry"]>
>;

export interface Mutation<Success, Error> {
  readonly result: Effect.Effect<Success, Error>;
}

export interface CreateMutation<EntityId, Success, Error> extends Mutation<
  Success,
  Error
> {
  readonly entityId: EntityId;
}

const CreateProjectIntent = CreateProject.Input.mapFields(Struct.omit(["id"]));
type CreateProjectInput = typeof CreateProjectIntent.Type;

const StartTimerIntent = StartTimer.Input.mapFields(
  Struct.omit(["id", "startedAt"])
);
type StartTimerInput = typeof StartTimerIntent.Type;

const StopTimerIntent = StopTimer.Input.mapFields(Struct.omit(["stoppedAt"]));
type StopTimerInput = typeof StopTimerIntent.Type;

const CreateTimeEntryIntent = CreateTimeEntry.Input.mapFields(
  Struct.omit(["id"])
);
type CreateTimeEntryInput = typeof CreateTimeEntryIntent.Type;

interface WorkspaceClientShape {
  readonly projects: {
    readonly create: (
      input: CreateProjectInput
    ) => Effect.Effect<
      CreateMutation<ProjectId, Project.Type, ProjectCreateError>,
      Schema.SchemaError
    >;
    readonly update: (
      input: typeof UpdateProject.Command.Type
    ) => Effect.Effect<
      Mutation<Project.Type, ProjectUpdateError>,
      Schema.SchemaError
    >;
  };
  readonly timer: {
    readonly start: (
      input: StartTimerInput
    ) => Effect.Effect<
      CreateMutation<TimeRecordId, Timer.Type, TimerStartError>,
      Schema.SchemaError
    >;
    readonly stop: (
      input: StopTimerInput
    ) => Effect.Effect<
      Mutation<TimeEntry.Type, TimerStopError>,
      Schema.SchemaError
    >;
  };
  readonly timeEntries: {
    readonly create: (
      input: CreateTimeEntryInput
    ) => Effect.Effect<
      CreateMutation<TimeRecordId, TimeEntry.Type, TimeEntryCreateError>,
      Schema.SchemaError
    >;
    readonly update: (
      input: typeof UpdateTimeEntry.Command.Type
    ) => Effect.Effect<
      Mutation<TimeEntry.Type, TimeEntryUpdateError>,
      Schema.SchemaError
    >;
    readonly delete: (
      input: typeof DeleteTimeEntry.Command.Type
    ) => Effect.Effect<
      Mutation<TimeEntry.Type, TimeEntryDeleteError>,
      Schema.SchemaError
    >;
  };
}

export interface WorkspaceClientScope {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
}

export class WorkspaceClient extends Context.Service<
  WorkspaceClient,
  WorkspaceClientShape
>()("@recount/runtime-client/WorkspaceClient") {
  static readonly layer = Layer.effect(
    WorkspaceClient,
    Effect.gen(function* () {
      const projectClient = yield* ProjectClient;
      const timeTrackingClient = yield* TimeTrackingClient;
      const queue = yield* Queue.make<Effect.Effect<void>>();

      yield* Queue.take(queue).pipe(
        Effect.flatMap((delivery) => delivery),
        Effect.forever,
        Effect.forkScoped({ startImmediately: true })
      );

      const submit = <Success, Error>(
        delivery: Effect.Effect<Success, Error>
      ): Effect.Effect<Mutation<Success, Error>> =>
        Effect.gen(function* () {
          const completion = yield* Deferred.make<Success, Error>();
          yield* Queue.offer(
            queue,
            delivery.pipe(
              Effect.exit,
              Effect.flatMap((exit) => Deferred.done(completion, exit)),
              Effect.asVoid
            )
          );
          return { result: Deferred.await(completion) };
        });

      return WorkspaceClient.of({
        projects: {
          create: (input) =>
            Effect.gen(function* () {
              const decoded =
                yield* Schema.decodeUnknownEffect(CreateProjectIntent)(input);
              const command = yield* CreateProject.Command.makeEffect(decoded);
              const mutation = yield* submit(
                projectClient.createProject(command)
              );
              return { ...mutation, entityId: command.id };
            }),
          update: (input) =>
            Effect.gen(function* () {
              const command = yield* Schema.decodeUnknownEffect(
                UpdateProject.Command
              )(input);
              return yield* submit(projectClient.updateProject(command));
            }),
        },
        timer: {
          start: (input) =>
            Effect.gen(function* () {
              const decoded =
                yield* Schema.decodeUnknownEffect(StartTimerIntent)(input);
              const command = yield* StartTimer.Command.makeEffect(decoded);
              const mutation = yield* submit(
                timeTrackingClient.startTimer(command)
              );
              return { ...mutation, entityId: command.id };
            }),
          stop: (input) =>
            Effect.gen(function* () {
              const decoded =
                yield* Schema.decodeUnknownEffect(StopTimerIntent)(input);
              const command = yield* StopTimer.Command.makeEffect(decoded);
              return yield* submit(timeTrackingClient.stopTimer(command));
            }),
        },
        timeEntries: {
          create: (input) =>
            Effect.gen(function* () {
              const decoded = yield* Schema.decodeUnknownEffect(
                CreateTimeEntryIntent
              )(input);
              const command =
                yield* CreateTimeEntry.Command.makeEffect(decoded);
              const mutation = yield* submit(
                timeTrackingClient.createTimeEntry(command)
              );
              return { ...mutation, entityId: command.id };
            }),
          update: (input) =>
            Effect.gen(function* () {
              const command = yield* Schema.decodeUnknownEffect(
                UpdateTimeEntry.Command
              )(input);
              return yield* submit(timeTrackingClient.updateTimeEntry(command));
            }),
          delete: (input) =>
            Effect.gen(function* () {
              const command = yield* Schema.decodeUnknownEffect(
                DeleteTimeEntry.Command
              )(input);
              return yield* submit(timeTrackingClient.deleteTimeEntry(command));
            }),
        },
      });
    })
  );
}
