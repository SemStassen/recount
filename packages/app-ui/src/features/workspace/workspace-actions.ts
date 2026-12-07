import { LeaveWorkspaceCommand } from "@recount/domain/workspace-member";
import { canRunCommand } from "@recount/kernel";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const createWorkspaceAction = defineAction({
  id: "workspace.create",
  label: "New workspace",
  icon: Icons.Plus,
  isAvailable: () => true,
  run: () => navigateTo({ to: "/create-workspace" }),
});

export const leaveWorkspaceAction = defineAction<WorkspaceView>({
  id: "workspace.leave",
  label: "Leave workspace",
  icon: Icons.ArrowLeft,
  isAvailable: (_, selfWorkspaceMember) =>
    canRunCommand(selfWorkspaceMember.role, LeaveWorkspaceCommand),
  confirmation: (workspace) => ({
    title: `Leave ${workspace.name}`,
    description:
      "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back.",
    confirmLabel: "Leave workspace",
  }),
  run: Effect.fnUntraced(function* () {
    yield* withExitToast(mutateWorkspace(LeaveWorkspaceCommand.make({})), {
      failure: "Couldn't leave workspace",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "You are the only owner of this workspace. Make someone else an owner first.",
      },
    });

    yield* navigateTo({ to: "/", reloadDocument: true });
  }),
});
