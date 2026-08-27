import { generateUUID, ProjectId } from "@recount/kernel";
import { CreateProjectCommand, UpdateProjectCommand } from "@recount/project";
import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import {
  BadRequestError,
  ForbiddenError,
  InternalServerError,
  ProjectNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { ProjectOperations } from "@recount/runtime-server";
import { Effect, Schema } from "effect";

export const ProjectsRpcHandlersLayer = ProjectRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* ProjectOperations;

    return {
      "v1/project/create": Effect.fn("Rpc.Project.create")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              CreateProjectCommand
            )({
              id: payload.id ?? ProjectId.make(generateUUID()),
              name: payload.name,
              isBillable: payload.isBillable ?? false,
            }).pipe(Effect.mapError(() => new BadRequestError()));

            return yield* operations.createProject(command);
          }),
        Effect.catchTags({
          "authorization/AuthorizationDeniedError": () =>
            Effect.fail(new ForbiddenError()),
          "db/DatabaseError": () => Effect.fail(new InternalServerError()),
          "repository/Unexpected": () => Effect.fail(new InternalServerError()),
        })
      ),
      "v1/project/update": Effect.fn("Rpc.Project.update")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* Schema.decodeUnknownEffect(
              UpdateProjectCommand
            )(payload).pipe(Effect.mapError(() => new BadRequestError()));

            return yield* operations.updateProject(command);
          }),
        Effect.catchTags({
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
