import { canSuspendWorkspaceMember } from "@recount/domain/workspace-member";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import {
  leaveWorkspaceMutation,
  suspendWorkspaceMemberMutation,
} from "#atoms/workspace-member.ts";
import type { ActiveWorkspaceMemberView } from "#atoms/workspace-member.ts";
import { defineAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";
import { confirm, navigate, toastExit } from "#runtime/action-services.ts";

export const leaveWorkspace = defineAction<ActiveWorkspaceMemberView>({
  id: "member.leave",
  label: "Leave workspace",
  icon: Icons.ArrowLeft,
  isAvailable: (workspaceMember, { self }) => workspaceMember.id === self.id,
  run: (_, { workspace }) =>
    confirm(
      {
        title: `Leave ${workspace.name}`,
        description:
          "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back.",
        confirmLabel: "Leave workspace",
      },
      Effect.gen(function* () {
        const exit = yield* Effect.exit(leaveWorkspaceMutation(workspace.id));

        yield* toastExit(exit, {
          failure: "Couldn't leave workspace",
          errorMessages: {
            "rpc/v1/LastWorkspaceOwnerError":
              "You are the only owner of this workspace. Make someone else an owner first.",
          },
        });

        if (Exit.isSuccess(exit)) {
          // A full load, so no open page of this Workspace reads the Workspace list without it.
          yield* navigate({ to: "/", reloadDocument: true });
        }

        return exit;
      })
    ),
});

const suspendMember = defineAction<ActiveWorkspaceMemberView>({
  id: "member.suspend",
  label: "Suspend member",
  icon: Icons.Close,
  isAvailable: (workspaceMember, { self }) =>
    canSuspendWorkspaceMember(self, workspaceMember),
  run: (workspaceMember, { workspace }) =>
    confirm(
      {
        title: `Suspend ${workspaceMember.username}`,
        description: `${workspaceMember.username} loses access to this workspace. Their time entries stay. Inviting them again gives back their access and history.`,
        confirmLabel: "Suspend member",
      },
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          suspendWorkspaceMemberMutation(workspace.id, workspaceMember.id)
        );

        yield* toastExit(exit, {
          failure: "Couldn't suspend member",
          errorMessages: {
            "rpc/v1/WorkspaceMemberNotFoundError":
              "This member no longer exists.",
          },
        });

        return exit;
      })
    ),
});

export const activeMemberActions: ReadonlyArray<
  Action<ActiveWorkspaceMemberView>
> = [leaveWorkspace, suspendMember];
