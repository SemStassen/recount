import { LeaveWorkspaceCommand } from "@recount/domain/workspace-member";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { defineAction } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import {
  askConfirmation,
  navigateTo,
  showExitToast,
} from "#runtime/ui-services.ts";

export const leaveWorkspaceAction = defineAction<WorkspaceView>({
  id: "workspace.leave",
  label: { short: "Leave workspace", full: "Leave workspace" },
  icon: Icons.ArrowLeft,
  isAvailable: () => true,
  run: Effect.fnUntraced(function* (workspace) {
    const isConfirmed = yield* askConfirmation({
      title: `Leave ${workspace.name}`,
      description:
        "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back.",
      confirmLabel: "Leave workspace",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      mutateWorkspace(LeaveWorkspaceCommand.make({}))
    );

    yield* showExitToast(exit, {
      failure: "Couldn't leave workspace",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "You are the only owner of this workspace. Make someone else an owner first.",
      },
    });

    if (Exit.isFailure(exit)) {
      return;
    }

    yield* navigateTo({ to: "/", reloadDocument: true });
  }),
});
