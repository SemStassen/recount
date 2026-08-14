import { ProjectsRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { ProjectsOperations } from "@recount/runtime-server";
import { Effect } from "effect";

export const ProjectsRpcHandlersLayer = ProjectsRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* ProjectsOperations;

    return {
      "v1/projects/create": Effect.fn("Rpc.Project.create")(
        (payload) => operations.createProject(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "project/ProjectAlreadyExistsError": () =>
            Effect.fail(new ProjectAlreadyExistsError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
      "v1/projects/update": Effect.fn("Rpc.Project.update")(
        (payload) => operations.updateProject(payload),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new BadRequestError()),
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
    };
  })
);
