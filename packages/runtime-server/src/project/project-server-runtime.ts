import type { RepositoryError, WorkspaceId } from "@recount/core";
import { applyProjectResult, decideProjectCommand } from "@recount/project";
import type {
  ProjectCommand,
  ProjectCommandError,
  ProjectEntity,
} from "@recount/project";
import { Context, Effect, Layer, Option, Ref, Schema, Semaphore } from "effect";

export interface ProjectScope {
  readonly workspaceId: WorkspaceId;
}

export class ProjectAuthorizationDenied extends Schema.TaggedErrorClass<ProjectAuthorizationDenied>()(
  "project/AuthorizationDenied",
  {}
) {}

export const ListProjectsOperation = Schema.TaggedStruct("project/List", {});
export type ListProjectsOperation = typeof ListProjectsOperation.Type;
export type ProjectOperation = ProjectCommand | ListProjectsOperation;

export class ProjectAuthorizer extends Context.Service<
  ProjectAuthorizer,
  {
    readonly authorize: (
      operation: ProjectOperation
    ) => Effect.Effect<ProjectScope, ProjectAuthorizationDenied>;
  }
>()("@recount/runtime-server/ProjectAuthorizer") {}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  {
    readonly list: (
      scope: ProjectScope
    ) => Effect.Effect<ReadonlyArray<ProjectEntity>, RepositoryError>;
    readonly execute: (
      scope: ProjectScope,
      command: ProjectCommand
    ) => Effect.Effect<
      Option.Option<ProjectEntity>,
      ProjectCommandError | RepositoryError
    >;
  }
>()("@recount/runtime-server/ProjectRepository") {}

export class ProjectServerRuntime extends Context.Service<
  ProjectServerRuntime,
  {
    readonly list: Effect.Effect<
      ReadonlyArray<ProjectEntity>,
      ProjectAuthorizationDenied | RepositoryError
    >;
    readonly execute: (
      command: ProjectCommand
    ) => Effect.Effect<
      Option.Option<ProjectEntity>,
      ProjectAuthorizationDenied | ProjectCommandError | RepositoryError
    >;
  }
>()("@recount/runtime-server/ProjectServerRuntime") {}

export const hardcodedProjectAuthorizerLayer = (workspaceId: WorkspaceId) =>
  Layer.succeed(
    ProjectAuthorizer,
    ProjectAuthorizer.of({
      authorize: () => Effect.succeed({ workspaceId }),
    })
  );

export const inMemoryProjectRepositoryLayer = (
  initialProjects: ReadonlyArray<ProjectEntity> = []
) =>
  Layer.effect(
    ProjectRepository,
    Effect.gen(function* () {
      const projects = yield* Ref.make(initialProjects);
      const writeLock = yield* Semaphore.make(1);

      return ProjectRepository.of({
        list: (scope) =>
          Ref.get(projects).pipe(
            Effect.map((all) =>
              all.filter((project) => project.workspaceId === scope.workspaceId)
            )
          ),
        execute: Effect.fnUntraced(function* (scope, command) {
          return yield* Semaphore.withPermit(
            writeLock,
            Effect.gen(function* () {
              const all = yield* Ref.get(projects);
              const project = Option.fromNullishOr(
                all.find(
                  (candidate) =>
                    candidate.workspaceId === scope.workspaceId &&
                    candidate.id === command.projectId
                )
              );
              const next = yield* decideProjectCommand(
                command,
                scope.workspaceId,
                project
              );
              yield* Ref.set(
                projects,
                applyProjectResult(all, scope.workspaceId, command, next)
              );

              return next;
            })
          );
        }),
      });
    })
  );

export const projectServerRuntimeLayer = Layer.effect(
  ProjectServerRuntime,
  Effect.gen(function* () {
    const authorizer = yield* ProjectAuthorizer;
    const repository = yield* ProjectRepository;

    return ProjectServerRuntime.of({
      list: Effect.gen(function* () {
        const scope = yield* authorizer.authorize(
          ListProjectsOperation.make({})
        );
        return yield* repository.list(scope);
      }),
      execute: Effect.fnUntraced(function* (command) {
        const scope = yield* authorizer.authorize(command);
        return yield* repository.execute(scope, command);
      }),
    });
  })
);
