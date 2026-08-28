import { CreateProjectCommand, UpdateProjectCommand } from "@recount/project";
import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import { ProjectNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ProjectOperations } from "@recount/runtime-server";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const ProjectsRpcHandlersLayer = ProjectRpcs.toLayer(
  Effect.succeed({
    "v1/project/create": Effect.fn("Rpc.Project.create")(
      (payload) =>
        Effect.gen(function* () {
          const operations = yield* ProjectOperations;
          const command = yield* CreateProjectCommand.makeEffect(payload);

          return yield* operations.createProject(command);
        }),
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "authorization/AuthorizationDeniedError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "db/DatabaseError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    ),
    "v1/project/update": Effect.fn("Rpc.Project.update")(
      (payload) =>
        Effect.gen(function* () {
          const operations = yield* ProjectOperations;
          const command = yield* UpdateProjectCommand.makeEffect(payload);

          return yield* operations.updateProject(command);
        }),
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
        "authorization/AuthorizationDeniedError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
        "db/DatabaseError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    ),
  })
);
