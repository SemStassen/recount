import type { WorkspaceMember } from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "@recount/protocol/rpc/v1/errors";
import { FileUrls } from "@recount/runtime-server/file";
import {
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
  WorkspaceMemberManagementOperations,
  WorkspaceMemberQueries,
} from "@recount/runtime-server/workspace-member";
import { Effect, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

const toWorkspaceMemberResponse = Effect.fnUntraced(function* <
  Variant extends WorkspaceMember,
>(workspaceMember: Variant) {
  const workspaceActor = yield* WorkspaceActor;
  const fileUrls = yield* FileUrls;

  return {
    ...workspaceMember,
    avatarUrl:
      workspaceMember.avatarFileId === null
        ? null
        : fileUrls.make({
            workspaceId: workspaceActor.workspaceId,
            fileId: workspaceMember.avatarFileId,
          }),
  };
});

export const workspaceMemberRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/get-self": Effect.fn("Rpc.WorkspaceMember.getSelf")(
    function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      const activeWorkspaceMember = yield* workspaceMemberQueries.getSelf;

      return yield* toWorkspaceMemberResponse(activeWorkspaceMember);
    },
    withWorkspaceExecution
  ),
  "v1/workspace-member/list": Effect.fn("Rpc.WorkspaceMember.list")(
    function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      const members = yield* workspaceMemberQueries.list;

      return yield* Effect.forEach(members, toWorkspaceMemberResponse, {
        concurrency: "unbounded",
      });
    },
    withWorkspaceExecution
  ),
  "v1/workspace-member/change-role": Effect.fn(
    "Rpc.WorkspaceMember.changeRole"
  )(
    function* (payload) {
      const workspaceMemberManagementOperations =
        yield* WorkspaceMemberManagementOperations;

      const command = yield* ChangeWorkspaceMemberRoleCommand.makeEffect({
        input: payload,
      });

      return yield* workspaceMemberManagementOperations.changeRole(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
      "workspace-member/WorkspaceMemberNotFoundError": () =>
        Effect.fail(new WorkspaceMemberNotFoundError()),
      "workspace-member/LastWorkspaceOwnerError": () =>
        Effect.fail(new LastWorkspaceOwnerError()),
    })
  ),
  "v1/workspace-member/leave": Effect.fn("Rpc.WorkspaceMember.leave")(
    function* () {
      const workspaceMemberManagementOperations =
        yield* WorkspaceMemberManagementOperations;

      return yield* workspaceMemberManagementOperations.leave(
        LeaveWorkspaceCommand.make({ input: {} })
      );
    },
    withWorkspaceExecution,
    Effect.catchTags({
      "workspace-member/LastWorkspaceOwnerError": () =>
        Effect.fail(new LastWorkspaceOwnerError()),
    })
  ),
  "v1/workspace-member/suspend": Effect.fn("Rpc.WorkspaceMember.suspend")(
    function* (payload) {
      const workspaceMemberManagementOperations =
        yield* WorkspaceMemberManagementOperations;

      const command = yield* SuspendWorkspaceMemberCommand.makeEffect({
        input: payload,
      });

      return yield* workspaceMemberManagementOperations.suspend(command);
    },
    withWorkspaceExecution,
    Effect.catchIf(SchemaIssue.isIssue, () =>
      Effect.fail(new HttpApiError.BadRequest())
    ),
    Effect.catchTags({
      "authorization/AuthorizationError": () =>
        Effect.fail(new HttpApiError.Forbidden()),
      "workspace-member/WorkspaceMemberNotFoundError": () =>
        Effect.fail(new WorkspaceMemberNotFoundError()),
    })
  ),
});
