import type { RepositoryError } from "@recount/kernel";
import { Effect, Context, Layer, Schema } from "effect";

import { WorkspaceRepository } from "./workspace-repository.service";
import { Workspace } from "./workspace.entity";

export class WorkspaceValidationError extends Schema.TaggedErrorClass<WorkspaceValidationError>()(
  "workspace/WorkspaceValidationError",
  {
    cause: Schema.Unknown,
  }
) {}

interface WorkspaceModuleShape {
  readonly create: (
    workspace: typeof Workspace.create.Type
  ) => Effect.Effect<
    typeof Workspace.entity.Type,
    RepositoryError.Unexpected | WorkspaceValidationError
  >;
}

export class WorkspaceModule extends Context.Service<
  WorkspaceModule,
  WorkspaceModuleShape
>()("@recount/workspace/WorkspaceModule") {
  static readonly layer = Layer.effect(
    WorkspaceModule,
    Effect.gen(function* () {
      const workspaceRepo = yield* WorkspaceRepository;

      return WorkspaceModule.of({
        create: Effect.fn("workspaceModule.create")(
          function* (workspace) {
            const workspaceDraft = yield* Workspace.makeEffect(workspace);

            return yield* workspaceRepo.insert(workspaceDraft);
          },
          Effect.catchTags({
            SchemaError: (e) =>
              Effect.fail(
                new WorkspaceValidationError({
                  cause: e,
                })
              ),
          })
        ),
      });
    })
  );
}
