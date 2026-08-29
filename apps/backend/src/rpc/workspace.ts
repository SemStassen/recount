import { WorkspaceRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceSlugReservedError } from "@recount/protocol/rpc/v1/errors";
import {
  CreateWorkspaceCommand,
  WorkspaceOperations,
} from "@recount/runtime-server";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

export const WorkspacesRpcHandlersLayer = WorkspaceRpcs.toLayer(
  Effect.gen(function* () {
    const operations = yield* WorkspaceOperations;

    return {
      "v1/workspace/create": Effect.fn("Rpc.Workspace.create")(
        (payload) =>
          Effect.gen(function* () {
            const command = yield* CreateWorkspaceCommand.makeEffect(payload);

            return yield* operations.createWorkspace(command);
          }),
        Effect.catchIf(SchemaIssue.isIssue, () =>
          Effect.fail(new HttpApiError.BadRequest())
        ),
        Effect.catchTags({
          "workspace/WorkspaceSlugReservedError": () =>
            Effect.fail(new WorkspaceSlugReservedError()),
          "db/DatabaseError": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      ),
      "v1/workspace/list": Effect.fn("Rpc.Workspace.list")(
        () => operations.listWorkspaces(),
        Effect.catchTags({
          "repository/Unexpected": () =>
            Effect.fail(new HttpApiError.InternalServerError()),
        })
      ),
    };
  })
);
