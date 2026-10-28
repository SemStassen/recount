import {
  ArchiveProjectCommand,
  UnarchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  UpdateProjectCommand,
  Project,
  ProjectOperations,
  ProjectName,
  ProjectPatch,
} from "@recount/domain/project";
import { ProjectRpcs } from "@recount/protocol/rpc/v1";
import {
  ClientNotAssignableError,
  ClientNotFoundError,
  ProjectInUseError,
  ProjectNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { ProjectQueries } from "@recount/runtime-server/project";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const projectRpcHandlersLayer = ProjectRpcs.toLayer({
  "v1/project/create": withWorkspaceExecution(
    Effect.fn("Rpc.Project.create")(
      function* (payload) {
        const projectOperations = yield* ProjectOperations;

        const command = yield* CreateProjectCommand.makeEffect({
          ...payload,
          name: yield* Schema.decodeEffect(ProjectName)(payload.name),
        });

        return yield* projectOperations.create(Project.make(command));
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "client/ClientNotFoundError": () =>
          Effect.fail(new ClientNotFoundError()),
        "project/ClientNotAssignableError": () =>
          Effect.fail(new ClientNotAssignableError()),
      })
    )
  ),
  "v1/project/update": withWorkspaceExecution(
    Effect.fn("Rpc.Project.update")(
      function* (payload) {
        const projectOperations = yield* ProjectOperations;

        const command = yield* UpdateProjectCommand.makeEffect({
          ...payload,
          patch: yield* Schema.decodeEffect(ProjectPatch)(payload.patch),
        });

        return yield* projectOperations.update(command.id, command.patch);
      },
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
      })
    )
  ),
  "v1/project/archive": withWorkspaceExecution(
    Effect.fn("Rpc.Project.archive")(
      function* (payload) {
        const projectOperations = yield* ProjectOperations;
        const command = yield* ArchiveProjectCommand.makeEffect(payload);

        return yield* projectOperations.archive(command.id, command.archivedAt);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
      })
    )
  ),
  "v1/project/unarchive": withWorkspaceExecution(
    Effect.fn("Rpc.Project.unarchive")(
      function* (payload) {
        const projectOperations = yield* ProjectOperations;
        const command = yield* UnarchiveProjectCommand.makeEffect(payload);

        return yield* projectOperations.unarchive(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
      })
    )
  ),
  "v1/project/delete": withWorkspaceExecution(
    Effect.fn("Rpc.Project.delete")(
      function* (payload) {
        const projectOperations = yield* ProjectOperations;
        const command = yield* DeleteProjectCommand.makeEffect(payload);

        return yield* projectOperations.delete(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "project/ProjectInUseError": () => Effect.fail(new ProjectInUseError()),
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
      })
    )
  ),
  "v1/project/get": withWorkspaceExecution(
    Effect.fn("Rpc.Project.get")(
      function* (payload) {
        const projectQueries = yield* ProjectQueries;

        return yield* projectQueries.getById(payload.id);
      },
      Effect.catchTags({
        "project/ProjectNotFoundError": () =>
          Effect.fail(new ProjectNotFoundError()),
      })
    )
  ),
  "v1/project/list": withWorkspaceExecution(
    Effect.fn("Rpc.Project.list")(function* () {
      const projectQueries = yield* ProjectQueries;

      return yield* projectQueries.list;
    })
  ),
});
