import {
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
  ProjectCommands,
} from "@recount/modules/project";
import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import { ProjectNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ProjectQueries } from "@recount/runtime-server/modules/project";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ProjectsRpcHandlersLayer = ProjectRpcs.toLayer(
  Effect.succeed({
    "v1/project/create": withWorkspaceExecution(
      Effect.fn("Rpc.Project.create")(
        (payload) =>
          Effect.gen(function* () {
            const commands = yield* ProjectCommands;
            const command = yield* CreateProjectCommand.makeEffect(payload);

            return yield* commands.create(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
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
            const commands = yield* ProjectCommands;
            const command = yield* UpdateProjectCommand.makeEffect(payload);

            return yield* commands.update(command);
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
    "v1/project/delete": withWorkspaceExecution(
      Effect.fn("Rpc.Project.delete")(
        (payload) =>
          Effect.gen(function* () {
            const commands = yield* ProjectCommands;
            const command = yield* DeleteProjectCommand.makeEffect(payload);

            return yield* commands.delete(command);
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
