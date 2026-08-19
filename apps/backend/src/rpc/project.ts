import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { ProjectOperations } from "@recount/runtime-server";
import { Effect } from "effect";

export const ProjectsRpcHandlersLayer = ProjectRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* ProjectOperations;

    return {
      "v1/project/create": Effect.fn("Rpc.Project.create")(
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
      "v1/project/update": Effect.fn("Rpc.Project.update")(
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
