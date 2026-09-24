import {
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
  ProjectCommandHandlers,
  ProjectName,
  ProjectPatch,
} from "@recount/modules/project";
import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import {
  ClientNotAssignableError,
  ClientNotFoundError,
  ProjectNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { ProjectQueries } from "@recount/runtime-server/modules/project";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ProjectsRpcHandlersLayer = ProjectRpcs.toLayer(
  Effect.succeed({
    "v1/project/create": withWorkspaceExecution(
      Effect.fn("Rpc.Project.create")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ProjectCommandHandlers;

            const command = yield* CreateProjectCommand.makeEffect({
              ...payload,
              name: yield* Schema.decodeEffect(ProjectName)(payload.name),
            });

            return yield* commandHandlers.create(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "project/ClientNotAssignableError": () =>
            Effect.fail(new ClientNotAssignableError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/project/update": withWorkspaceExecution(
      Effect.fn("Rpc.Project.update")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ProjectCommandHandlers;

            const command = yield* UpdateProjectCommand.makeEffect({
              ...payload,
              patch: yield* Schema.decodeEffect(ProjectPatch)(payload.patch),
            });

            return yield* commandHandlers.update(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
          "client/ClientNotFoundError": () =>
            Effect.fail(new ClientNotFoundError()),
          "project/ClientNotAssignableError": () =>
            Effect.fail(new ClientNotAssignableError()),
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/project/delete": withWorkspaceExecution(
      Effect.fn("Rpc.Project.delete")(
        (payload) =>
          Effect.gen(function* () {
            const commandHandlers = yield* ProjectCommandHandlers;
            const command = yield* DeleteProjectCommand.makeEffect(payload);

            return yield* commandHandlers.delete(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
          "transaction/TransactionError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/project/get": withWorkspaceExecution(
      Effect.fn("Rpc.Project.get")(
        (payload) =>
          Effect.gen(function* () {
            const queries = yield* ProjectQueries;

            return yield* queries.get(payload.id);
          }),
        Effect.catchTags({
          "project/ProjectNotFoundError": () =>
            Effect.fail(new ProjectNotFoundError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
    "v1/project/list": withWorkspaceExecution(
      Effect.fn("Rpc.Project.list")(
        () =>
          Effect.gen(function* () {
            const queries = yield* ProjectQueries;

            return yield* queries.list();
          }),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      )
    ),
  })
);
