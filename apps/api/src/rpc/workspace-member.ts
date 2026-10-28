import {
  UpdateSelfWorkspaceMemberCommand,
  WorkspaceMemberOperations,
  WorkspaceMemberPatch,
} from "@recount/domain/workspace-member";
import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/v1";
import {
  AvatarOperations,
  SetAvatarCommand,
} from "@recount/runtime-server/avatar";
import { WorkspaceMemberQueries } from "@recount/runtime-server/workspace-member";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const workspaceMemberRpcHandlersLayer = WorkspaceMemberRpcs.toLayer({
  "v1/workspace-member/get-self": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.getSelf")(
      function* () {
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;
        const actor = yield* WorkspaceActor;

        return yield* workspaceMemberQueries.getById(actor.workspaceMemberId);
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

        return yield* workspaceMemberOperations.updateSelf(command.patch);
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
  "v1/workspace-member/set-self-avatar": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.setSelfAvatar")(
      function* (payload) {
        const avatarOperations = yield* AvatarOperations;

        const command = yield* SetAvatarCommand.makeEffect(payload);

        return yield* avatarOperations.setSelfAvatar(command);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "workspace-member/WorkspaceMemberNotFoundError": () =>
          Effect.fail(new HttpApiError.Forbidden()),
      })
    )
  ),
  "v1/workspace-member/list": withWorkspaceExecution(
    Effect.fn("Rpc.WorkspaceMember.list")(function* () {
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;

      return yield* workspaceMemberQueries.list;
    })
  ),
});
