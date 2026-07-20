import type { ProjectScope } from "@recount/project";
import {
  ArchiveProject,
  CreateProject,
  ProjectCommands,
  RestoreProject,
  UpdateProject,
} from "@recount/project";
import { Context, Effect, Layer, Schema } from "effect";

import { makeCommandHandler } from "../command-handler";
import { ProjectQueries, layer as projectQueryLayer } from "./project-queries";
import { layer as projectRepositoryLayer } from "./project-repository.layer";

export type Operation =
  | {
      readonly _tag: "CreateProject";
      readonly command: typeof CreateProject.Command.Type;
    }
  | {
      readonly _tag: "UpdateProject";
      readonly command: typeof UpdateProject.Command.Type;
    }
  | {
      readonly _tag: "ArchiveProject";
      readonly command: typeof ArchiveProject.Command.Type;
    }
  | {
      readonly _tag: "RestoreProject";
      readonly command: typeof RestoreProject.Command.Type;
    }
  | { readonly _tag: "ListProjects"; readonly includeArchived: boolean };

export class AuthorizationDeniedError extends Schema.TaggedErrorClass<AuthorizationDeniedError>()(
  "project/ProjectAuthorizationDeniedError",
  {}
) {}

export class Authorizer extends Context.Service<
  Authorizer,
  {
    readonly authorize: (
      operation: Operation
    ) => Effect.Effect<ProjectScope, AuthorizationDeniedError>;
  }
>()("@recount/runtime-server/ProjectAuthorizer") {}

export class Runtime extends Context.Service<Runtime>()(
  "@recount/runtime-server/ProjectServerRuntime",
  {
    make: Effect.gen(function* () {
      const authorizer = yield* Authorizer;
      const commands = yield* ProjectCommands;
      const queries = yield* ProjectQueries;
      const handle = yield* makeCommandHandler;

      const listProjects = (includeArchived: boolean) =>
        Effect.gen(function* () {
          const scope = yield* authorizer.authorize({
            _tag: "ListProjects",
            includeArchived,
          });
          return yield* includeArchived
            ? queries.all({ scope })
            : queries.available({ scope });
        });

      return {
        projects: listProjects(false),
        allProjects: listProjects(true),
        createProject: handle(
          CreateProject.Command,
          (command) => authorizer.authorize({ _tag: "CreateProject", command }),
          ({ command, scope }) => commands.create({ command, scope })
        ),
        updateProject: handle(
          UpdateProject.Command,
          (command) => authorizer.authorize({ _tag: "UpdateProject", command }),
          ({ command, scope }) => commands.update({ command, scope })
        ),
        archiveProject: handle(
          ArchiveProject.Command,
          (command) =>
            authorizer.authorize({ _tag: "ArchiveProject", command }),
          ({ command, scope }) => commands.archive({ command, scope })
        ),
        restoreProject: handle(
          RestoreProject.Command,
          (command) =>
            authorizer.authorize({ _tag: "RestoreProject", command }),
          ({ command, scope }) => commands.restore({ command, scope })
        ),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(Runtime, Runtime.make).pipe(
    Layer.provide(ProjectCommands.layer)
  );

  static readonly layerPostgres = Runtime.layer.pipe(
    Layer.provide(Layer.mergeAll(projectQueryLayer, projectRepositoryLayer))
  );
}
