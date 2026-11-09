import { WorkspaceName } from "@recount/domain/workspace";
import type { Workspace } from "@recount/domain/workspace";
import { UserActor } from "@recount/kernel";
import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceSlugTakenError } from "@recount/protocol/rpc/v1/errors";
import { FileUrls } from "@recount/runtime-server/file";
import {
  CreateWorkspaceCommand,
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "@recount/runtime-server/workspace";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withUserExecution } from "./with-user-execution.ts";

const toWorkspaceResponse = Effect.fnUntraced(function* (workspace: Workspace) {
  const fileUrls = yield* FileUrls;

  return {
    ...workspace,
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
  "v1/workspace/create": Effect.fn("Rpc.Workspace.create")(
    (payload) =>
      Effect.gen(function* () {
        const workspaceCreationOperations = yield* WorkspaceCreationOperations;

        const name = yield* Schema.decodeEffect(WorkspaceName)(payload.name);

        const command = yield* CreateWorkspaceCommand.makeEffect({
          ...payload,
          name,
        });

        const workspace = yield* workspaceCreationOperations.create(command);

        return yield* toWorkspaceResponse(workspace);
      }),
    withUserExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
      "workspace/WorkspaceSlugTakenError": () =>
        Effect.fail(new WorkspaceSlugTakenError()),
    })
  ),
  "v1/workspace/list": Effect.fn("Rpc.Workspace.list")(
    () =>
      Effect.gen(function* () {
        const userActor = yield* UserActor;
        const workspaceQueries = yield* WorkspaceQueries;

        const workspaces = yield* workspaceQueries.listForUser(
          userActor.userId
        );

        return yield* Effect.forEach(workspaces, toWorkspaceResponse, {
          concurrency: "unbounded",
        });
      }),
    withUserExecution
  ),
});
