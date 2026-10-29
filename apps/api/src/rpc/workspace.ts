import {
  UpdateWorkspaceCommand,
  WorkspaceOperations,
  WorkspacePatch,
} from "@recount/domain/workspace";
import type { Workspace } from "@recount/domain/workspace";
import { UserActor } from "@recount/kernel";
import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import {
  WorkspaceNotFoundError,
  WorkspaceSlugTakenError,
} from "@recount/protocol/rpc/v1/errors";
import { FileUrls } from "@recount/runtime-server/file";
import {
  CreateWorkspaceCommand,
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "@recount/runtime-server/workspace";
import { Effect, Schema, SchemaIssue, Struct } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";
import { withWorkspaceExecution } from "./with-workspace-execution.ts";

const toWorkspaceResponse = Effect.fnUntraced(function* (workspace: Workspace) {
  const fileUrls = yield* FileUrls;

  return {
    ...Struct.omit(workspace, ["logoFileId"]),
    logoUrl:
      workspace.logoFileId === null
        ? null
        : fileUrls.make({
            workspaceId: workspace.id,
            fileId: workspace.logoFileId,
          }),
  };
});

export const workspaceRpcHandlersLayer = WorkspaceRpcs.toLayer({
  "v1/workspace/create": withUserExecution(
    Effect.fn("Rpc.Workspace.create")(
      (payload) =>
        Effect.gen(function* () {
          const workspaceCreationOperations =
            yield* WorkspaceCreationOperations;

          const command = yield* CreateWorkspaceCommand.makeEffect(payload);

          const workspace = yield* workspaceCreationOperations.create(command);

          return yield* toWorkspaceResponse(workspace);
        }),
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "workspace/WorkspaceSlugTakenError": () =>
          Effect.fail(new WorkspaceSlugTakenError()),
      })
    )
  ),
  "v1/workspace/update": withWorkspaceExecution(
    Effect.fn("Rpc.Workspace.update")(
      function* (payload) {
        const workspaceOperations = yield* WorkspaceOperations;

        const command = yield* UpdateWorkspaceCommand.makeEffect({
          patch: yield* Schema.decodeEffect(WorkspacePatch)(payload),
        });

        const workspace = yield* workspaceOperations.update(command);

        return yield* toWorkspaceResponse(workspace);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "workspace/WorkspaceNotFoundError": () =>
          Effect.fail(new WorkspaceNotFoundError()),
      })
    )
  ),
  "v1/workspace/list": withUserExecution(
    Effect.fn("Rpc.Workspace.list")(() =>
      Effect.gen(function* () {
        const user = yield* UserActor;
        const workspaceQueries = yield* WorkspaceQueries;

        const workspaces = yield* workspaceQueries.listForUser(user.userId);

        return yield* Effect.forEach(workspaces, toWorkspaceResponse, {
          concurrency: "unbounded",
        });
      })
    )
  ),
});
