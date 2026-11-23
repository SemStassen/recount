import type { Workspace } from "@recount/domain/workspace";
import { UserActor } from "@recount/kernel";
import { WorkspaceRpcs } from "@recount/protocol/rpc";
import { Effect } from "effect";

import { FileUrls } from "#capabilities/file";
import {
  CreateWorkspaceCommand,
  WorkspaceCreationOperations,
  WorkspaceQueries,
} from "#capabilities/workspace";
import { withUserExecution } from "#execution";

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
  "workspace/create": Effect.fn("Rpc.Workspace.create")(
    (payload) =>
      Effect.gen(function* () {
        const workspaceCreationOperations = yield* WorkspaceCreationOperations;

        const command = CreateWorkspaceCommand.make(payload);

        const workspace = yield* workspaceCreationOperations.create(command);

        return yield* toWorkspaceResponse(workspace);
      }),
    withUserExecution
  ),
  "workspace/list": Effect.fn("Rpc.Workspace.list")(
    () =>
      Effect.gen(function* () {
        const userActor = yield* UserActor;
        const workspaceQueries = yield* WorkspaceQueries;

        const workspaces = yield* workspaceQueries.listForUser(
          userActor.userId
        );

        return yield* Effect.forEach(workspaces, toWorkspaceResponse, {
          concurrency: 1,
        });
      }),
    withUserExecution
  ),
});
