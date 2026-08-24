import type { WorkspaceId } from "@recount/kernel";
import type { ProjectAlreadyExistsError } from "@recount/project";
import {
  Project,
  CreateProject,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  UpdateProject,
} from "@recount/project";
import {
  Context,
  Effect,
  Exit,
  Layer,
  Ref,
  Result,
  Schema,
  Semaphore,
  Stream,
  SubscriptionRef,
} from "effect";

import { materialize } from "../materialize.ts";
import {
  makeProjectRepository,
  projectState,
  removeProject,
  setProject,
} from "./project-client-state.ts";
import type { State } from "./project-client-state.ts";

/**
 * Caller intent: the create command with its generated identity made
 * absentable. Re-decoding a materialized command preserves its identity.
 */
export const CreateProjectIntent = CreateProject.Command.mapFields(
  (fields) => ({
    ...fields,
    id: Schema.optionalKey(fields.id),
  })
);

export class ProjectTransportError extends Schema.TaggedError<ProjectTransportError>()(
  "project/ProjectTransportError",
  { cause: Schema.Unknown }
) {}

export class ProjectTransport extends Context.Service<
  ProjectTransport,
  {
    readonly createProject: (
      command: typeof CreateProject.Command.Type
    ) => Effect.Effect<
      Project,
      ProjectAlreadyExistsError | ProjectTransportError
    >;
    readonly updateProject: (
      command: typeof UpdateProject.Command.Type
    ) => Effect.Effect<Project, ProjectNotFoundError | ProjectTransportError>;
  }
>()("@recount/runtime-client/ProjectTransport") {}

type RuntimeError<E> = E | Schema.SchemaError | ProjectTransportError;

interface ProjectClientShape {
  readonly projects: Effect.Effect<ReadonlyArray<Project>>;
  readonly changes: Stream.Stream<ReadonlyArray<Project>>;
  readonly createProject: (
    input: unknown
  ) => Effect.Effect<Project, RuntimeError<ProjectAlreadyExistsError>>;
  readonly updateProject: (
    input: unknown
  ) => Effect.Effect<Project, RuntimeError<ProjectNotFoundError>>;
}

const validateResponse = (
  project: Project,
  projectId: Project["id"],
  workspaceId: WorkspaceId
) =>
  Schema.is(Project)(project) &&
  project.id === projectId &&
  project.workspaceId === workspaceId
    ? Effect.succeed(project)
    : Effect.fail(
        new ProjectTransportError({
          cause: "Project response does not match the submitted command scope",
        })
      );

export class ProjectClient extends Context.Service<
  ProjectClient,
  ProjectClientShape
>()("@recount/runtime-client/ProjectClientRuntime") {
  static readonly layer = (
    workspaceId: WorkspaceId,
    initialProjects: ReadonlyArray<Project> = []
  ) =>
    Layer.effect(
      ProjectClient,
      Effect.gen(function* () {
        const scope = { workspaceId } as const;
        const transport = yield* ProjectTransport;
        const state = yield* SubscriptionRef.make<State>({
          authoritative: initialProjects.filter(
            (project) => project.workspaceId === workspaceId
          ),
          pending: [],
        });
        const nextPendingId = yield* Ref.make(0);
        const stateSemaphore = yield* Semaphore.make(1);
        const deliverySemaphore = yield* Semaphore.make(1);

        const settle = (
          pendingId: number,
          projectId: Project["id"],
          exit: Exit.Exit<Result.Result<Project, unknown>, unknown>
        ) =>
          Semaphore.withPermit(
            stateSemaphore,
            SubscriptionRef.update(state, (current) => ({
              ...current,
              authoritative: Exit.isSuccess(exit)
                ? Result.match(exit.value, {
                    onFailure: (error) =>
                      Schema.is(ProjectNotFoundError)(error)
                        ? removeProject(current.authoritative, projectId)
                        : current.authoritative,
                    onSuccess: (project) =>
                      setProject(current.authoritative, project),
                  })
                : current.authoritative,
              pending: current.pending.filter(
                (write) => write.id !== pendingId
              ),
            }))
          );

        const submit = <PredictionError, E>(
          projectId: Project["id"],
          predict: (
            commands: ProjectCommands["Service"]
          ) => Effect.Effect<Project, PredictionError>,
          delivery: Effect.Effect<Project, E | ProjectTransportError>
        ): Effect.Effect<Project, RuntimeError<E>> =>
          Effect.gen(function* () {
            const pendingId = yield* Ref.getAndUpdate(
              nextPendingId,
              (id) => id + 1
            );
            const isSettled = yield* Ref.make(false);
            const settleOnce = <Failure, Defect>(
              exit: Exit.Exit<Result.Result<Project, Failure>, Defect>
            ) =>
              Ref.getAndSet(isSettled, true).pipe(
                Effect.flatMap((settled) =>
                  settled ? Effect.void : settle(pendingId, projectId, exit)
                )
              );
            const repository = makeProjectRepository(state, pendingId);
            const commands = yield* ProjectCommands.pipe(
              Effect.provide(ProjectCommands.layer),
              Effect.provideService(ProjectRepository, repository)
            );
            yield* Semaphore.withPermit(
              stateSemaphore,
              Effect.gen(function* () {
                const snapshot = yield* SubscriptionRef.get(state);
                // Local facts can be stale, so prediction failure must not suppress delivery.
                yield* predict(commands).pipe(
                  Effect.onExit((exit) =>
                    Exit.isFailure(exit)
                      ? SubscriptionRef.set(state, snapshot)
                      : Effect.void
                  ),
                  Effect.result
                );
              })
            );

            // Settle both interruption while waiting for the permit and interruption during delivery.
            const result = yield* Semaphore.withPermit(
              deliverySemaphore,
              delivery.pipe(Effect.result).pipe(Effect.onExit(settleOnce))
            ).pipe(Effect.onExit(settleOnce));

            return yield* Result.match(result, {
              onFailure: Effect.fail,
              onSuccess: Effect.succeed,
            });
          });

        const projects = SubscriptionRef.get(state).pipe(
          Effect.map(projectState)
        );
        const changes = SubscriptionRef.changes(state).pipe(
          Stream.map(projectState)
        );

        return ProjectClient.of({
          projects,
          changes,
          createProject: (input: unknown) =>
            Effect.gen(function* () {
              const decoded =
                yield* Schema.decodeUnknownEffect(CreateProjectIntent)(input);
              const command = yield* materialize(
                CreateProject.Command.makeEffect(decoded)
              );
              return yield* submit(
                command.id,
                (commands) => commands.create({ scope, command }),
                transport
                  .createProject(command)
                  .pipe(
                    Effect.flatMap((project) =>
                      validateResponse(project, command.id, workspaceId)
                    )
                  )
              );
            }),
          updateProject: (input: unknown) =>
            Effect.gen(function* () {
              const command = yield* Schema.decodeUnknownEffect(
                UpdateProject.Command
              )(input);
              return yield* submit(
                command.projectId,
                (commands) => commands.update({ scope, command }),
                transport
                  .updateProject(command)
                  .pipe(
                    Effect.flatMap((project) =>
                      validateResponse(project, command.projectId, workspaceId)
                    )
                  )
              );
            }),
        });
      })
    );
}
