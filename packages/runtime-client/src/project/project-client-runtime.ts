import type { WorkspaceId } from "@recount/core";
import { applyProjectResult, decideProjectCommand } from "@recount/project";
import type {
  ProjectCommand,
  ProjectCommandError,
  ProjectEntity,
} from "@recount/project";
import {
  Context,
  Effect,
  Exit,
  Layer,
  Option,
  Result,
  Schema,
  Semaphore,
  Stream,
  SubscriptionRef,
} from "effect";

export class ProjectTransportError extends Schema.TaggedErrorClass<ProjectTransportError>()(
  "project/TransportError",
  { cause: Schema.Unknown }
) {}

export class ProjectCommandTransport extends Context.Service<
  ProjectCommandTransport,
  {
    readonly execute: (
      command: ProjectCommand
    ) => Effect.Effect<
      Option.Option<ProjectEntity>,
      ProjectCommandError | ProjectTransportError
    >;
  }
>()("@recount/runtime-client/ProjectCommandTransport") {}

export class ProjectClientRuntime extends Context.Service<
  ProjectClientRuntime,
  {
    readonly projects: Effect.Effect<ReadonlyArray<ProjectEntity>>;
    readonly changes: Stream.Stream<ReadonlyArray<ProjectEntity>>;
    readonly preview: (
      command: ProjectCommand
    ) => Effect.Effect<Option.Option<ProjectEntity>, ProjectCommandError>;
    readonly dispatch: (
      command: ProjectCommand
    ) => Effect.Effect<
      Option.Option<ProjectEntity>,
      ProjectCommandError | ProjectTransportError
    >;
  }
>()("@recount/runtime-client/ProjectClientRuntime") {}

interface PendingProjectCommand {
  readonly id: number;
  readonly command: ProjectCommand;
  readonly prediction: Option.Option<Option.Option<ProjectEntity>>;
}

interface ProjectClientState {
  readonly authoritative: ReadonlyArray<ProjectEntity>;
  readonly nextPendingId: number;
  readonly pending: ReadonlyArray<PendingProjectCommand>;
}

const findProject = (
  workspaceId: WorkspaceId,
  projects: ReadonlyArray<ProjectEntity>,
  command: ProjectCommand
) =>
  Option.fromNullishOr(
    projects.find(
      (project) =>
        project.workspaceId === workspaceId && project.id === command.projectId
    )
  );

const projectState = (
  workspaceId: WorkspaceId,
  state: ProjectClientState
): ReadonlyArray<ProjectEntity> => {
  let projected = state.authoritative;

  for (const { command, prediction } of state.pending) {
    if (Option.isSome(prediction)) {
      projected = applyProjectResult(
        projected,
        workspaceId,
        command,
        prediction.value
      );
    }
  }

  return projected;
};

export const projectClientRuntimeLayer = (
  workspaceId: WorkspaceId,
  initialProjects: ReadonlyArray<ProjectEntity> = []
) =>
  Layer.effect(
    ProjectClientRuntime,
    Effect.gen(function* () {
      const transport = yield* ProjectCommandTransport;
      const state = yield* SubscriptionRef.make<ProjectClientState>({
        authoritative: initialProjects.filter(
          (project) => project.workspaceId === workspaceId
        ),
        nextPendingId: 0,
        pending: [],
      });
      const stateSemaphore = yield* Semaphore.make(1);
      const transportSemaphore = yield* Semaphore.make(1);
      const projected = projectState.bind(undefined, workspaceId);

      return ProjectClientRuntime.of({
        projects: SubscriptionRef.get(state).pipe(Effect.map(projected)),
        changes: SubscriptionRef.changes(state).pipe(Stream.map(projected)),
        preview: (command) =>
          SubscriptionRef.get(state).pipe(
            Effect.flatMap((current) =>
              decideProjectCommand(
                command,
                workspaceId,
                findProject(workspaceId, projected(current), command)
              )
            )
          ),
        dispatch: Effect.fnUntraced(function* (command) {
          const pendingId = yield* Semaphore.withPermit(
            stateSemaphore,
            Effect.gen(function* () {
              const current = yield* SubscriptionRef.get(state);
              const prediction = yield* decideProjectCommand(
                command,
                workspaceId,
                findProject(workspaceId, projected(current), command)
              ).pipe(Effect.option);

              return yield* SubscriptionRef.modify(state, (latest) => [
                latest.nextPendingId,
                {
                  ...latest,
                  nextPendingId: latest.nextPendingId + 1,
                  pending: [
                    ...latest.pending,
                    { id: latest.nextPendingId, command, prediction },
                  ],
                },
              ]);
            })
          );

          const result = yield* Semaphore.withPermit(
            transportSemaphore,
            transport.execute(command).pipe(Effect.result)
          ).pipe(
            Effect.onExit((exit) =>
              SubscriptionRef.update(state, (current) => {
                const authoritative = Exit.isSuccess(exit)
                  ? Result.match(exit.value, {
                      onSuccess: (next) =>
                        applyProjectResult(
                          current.authoritative,
                          workspaceId,
                          command,
                          next
                        ),
                      onFailure: (error) =>
                        error._tag === "project/NotFound"
                          ? current.authoritative.filter(
                              (project) =>
                                project.workspaceId !== workspaceId ||
                                project.id !== command.projectId
                            )
                          : current.authoritative,
                    })
                  : current.authoritative;

                return {
                  ...current,
                  authoritative,
                  pending: current.pending.filter(
                    (pending) => pending.id !== pendingId
                  ),
                };
              })
            )
          );

          return yield* Result.match(result, {
            onFailure: Effect.fail,
            onSuccess: Effect.succeed,
          });
        }),
      });
    })
  );
