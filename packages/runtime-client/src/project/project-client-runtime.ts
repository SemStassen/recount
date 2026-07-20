import type { WorkspaceId } from "@recount/core";
import type { Project, ProjectAlreadyExistsError } from "@recount/project";
import {
  ArchiveProject,
  CreateProject,
  ProjectCommands,
  ProjectNotFoundError,
  ProjectRepository,
  ProjectScope,
  RestoreProject,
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

import {
  availableProjects,
  makeProjectRepository,
  projectState,
  removeProject,
  setProject,
} from "./project-client-state";
import type { State } from "./project-client-state";

export class TransportError extends Schema.TaggedErrorClass<TransportError>()(
  "project/ProjectTransportError",
  { cause: Schema.Unknown }
) {}

export class Transport extends Context.Service<
  Transport,
  {
    readonly createProject: (
      command: typeof CreateProject.Command.Type
    ) => Effect.Effect<Project, ProjectAlreadyExistsError | TransportError>;
    readonly updateProject: (
      command: typeof UpdateProject.Command.Type
    ) => Effect.Effect<Project, ProjectNotFoundError | TransportError>;
    readonly archiveProject: (
      command: typeof ArchiveProject.Command.Type
    ) => Effect.Effect<Project, ProjectNotFoundError | TransportError>;
    readonly restoreProject: (
      command: typeof RestoreProject.Command.Type
    ) => Effect.Effect<Project, ProjectNotFoundError | TransportError>;
  }
>()("@recount/runtime-client/ProjectTransport") {}

type RuntimeError<E> = E | Schema.SchemaError | TransportError;

export class Runtime extends Context.Service<
  Runtime,
  {
    readonly projects: Effect.Effect<ReadonlyArray<Project>>;
    readonly allProjects: Effect.Effect<ReadonlyArray<Project>>;
    readonly changes: Stream.Stream<ReadonlyArray<Project>>;
    readonly allChanges: Stream.Stream<ReadonlyArray<Project>>;
    readonly createProject: (
      input: unknown
    ) => Effect.Effect<Project, RuntimeError<ProjectAlreadyExistsError>>;
    readonly updateProject: (
      input: unknown
    ) => Effect.Effect<Project, RuntimeError<ProjectNotFoundError>>;
    readonly archiveProject: (
      input: unknown
    ) => Effect.Effect<Project, RuntimeError<ProjectNotFoundError>>;
    readonly restoreProject: (
      input: unknown
    ) => Effect.Effect<Project, RuntimeError<ProjectNotFoundError>>;
  }
>()("@recount/runtime-client/ProjectClientRuntime") {}

const validateResponse = (
  project: Project,
  projectId: Project["id"],
  workspaceId: WorkspaceId
) =>
  project.id === projectId && project.workspaceId === workspaceId
    ? Effect.succeed(project)
    : Effect.fail(
        new TransportError({
          cause: "Project response does not match the submitted command scope",
        })
      );

export const make = (
  workspaceId: WorkspaceId,
  initialProjects: ReadonlyArray<Project> = []
) =>
  Effect.gen(function* () {
    const scope = ProjectScope.make({ workspaceId });
    const transport = yield* Transport;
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
          pending: current.pending.filter((write) => write.id !== pendingId),
        }))
      );

    const submit = <PredictionError, E>(
      projectId: Project["id"],
      predict: (
        commands: ProjectCommands["Service"]
      ) => Effect.Effect<Project, PredictionError>,
      delivery: Effect.Effect<Project, E | TransportError>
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
        const commands = yield* ProjectCommands.make.pipe(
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

    const allProjects = SubscriptionRef.get(state).pipe(
      Effect.map(projectState)
    );
    const allChanges = SubscriptionRef.changes(state).pipe(
      Stream.map(projectState)
    );

    return Runtime.of({
      projects: allProjects.pipe(Effect.map(availableProjects)),
      allProjects,
      changes: allChanges.pipe(Stream.map(availableProjects)),
      allChanges,
      createProject: (input: unknown) =>
        Effect.gen(function* () {
          const decoded = yield* Schema.decodeUnknownEffect(
            CreateProject.Input
          )(input);
          const command = yield* CreateProject.Command.makeEffect(decoded);
          return yield* submit(
            command.projectId,
            (commands) => commands.create({ command, scope }),
            transport
              .createProject(command)
              .pipe(
                Effect.flatMap((project) =>
                  validateResponse(project, command.projectId, workspaceId)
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
            (commands) => commands.update({ command, scope }),
            transport
              .updateProject(command)
              .pipe(
                Effect.flatMap((project) =>
                  validateResponse(project, command.projectId, workspaceId)
                )
              )
          );
        }),
      archiveProject: (input: unknown) =>
        Effect.gen(function* () {
          const command = yield* Schema.decodeUnknownEffect(
            ArchiveProject.Command
          )(input);
          return yield* submit(
            command.projectId,
            (commands) => commands.archive({ command, scope }),
            transport
              .archiveProject(command)
              .pipe(
                Effect.flatMap((project) =>
                  validateResponse(project, command.projectId, workspaceId)
                )
              )
          );
        }),
      restoreProject: (input: unknown) =>
        Effect.gen(function* () {
          const command = yield* Schema.decodeUnknownEffect(
            RestoreProject.Command
          )(input);
          return yield* submit(
            command.projectId,
            (commands) => commands.restore({ command, scope }),
            transport
              .restoreProject(command)
              .pipe(
                Effect.flatMap((project) =>
                  validateResponse(project, command.projectId, workspaceId)
                )
              )
          );
        }),
    });
  });

export const layer = (
  workspaceId: WorkspaceId,
  initialProjects: ReadonlyArray<Project> = []
) => Layer.effect(Runtime, make(workspaceId, initialProjects));
