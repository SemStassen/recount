import type { WorkspaceMember } from "@recount/domain/workspace-member";
import {
  UpdateSelfWorkspaceMemberCommand,
  WorkspaceMemberOperations,
  WorkspaceMemberPatch,
} from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import { FileUrls } from "@recount/runtime-server/file";
import { WorkspaceMemberQueries } from "@recount/runtime-server/workspace-member";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

const toWorkspaceMemberResponse = Effect.fnUntraced(function* <
  Member extends WorkspaceMember,
>(member: Member) {
  const actor = yield* WorkspaceActor;
  const fileUrls = yield* FileUrls;

  return {
    ...member,
    avatarUrl:
      member.avatarFileId === null
        ? null
        : fileUrls.make({
            workspaceId: actor.workspaceId,
            fileId: member.avatarFileId,
          }),
  };
});

export const workspaceMemberRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/get-self": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.getSelf")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;
        const actor = yield* WorkspaceActor;

        return yield* toWorkspaceMemberResponse(
          yield* workspaceMemberQueries.getById(actor.workspaceMemberId)
        );
      },
      Effect.catchTags({
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
      })
    )
  ),
  "v1/workspace-member/update-self": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.updateSelf")(
      function* (payload) {
        const workspaceMemberOperations = yield* WorkspaceMemberOperations;

        const command = yield* UpdateSelfWorkspaceMemberCommand.makeEffect({
          patch: yield* Schema.decodeEffect(WorkspaceMemberPatch)(payload),
        });

        return yield* toWorkspaceMemberResponse(
          yield* workspaceMemberOperations.updateSelf(command.patch)
        );
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
      })
    )
  ),
  "v1/workspace-member/list": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.list")(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      const members = yield* workspaceMemberQueries.list;

      // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach is not Array.forEach.
      return yield* Effect.forEach(members, toWorkspaceMemberResponse);
    })
  ),
});
