import { LeaveWorkspaceCommand } from "@recount/domain/workspace-member";
import { Button } from "@recount/ui/button";
import {
  createDialogHandle,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Exit } from "effect";
import { AsyncResult } from "effect/reactivity";

import { leaveWorkspaceMutation } from "#atoms/workspace-member.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/use-workspace-atom.ts";
import { useWorkspace } from "#hooks/use-workspace.ts";
import { workspaceRoute } from "#lib/workspace-route.ts";

export const leaveWorkspaceDialogHandle = createDialogHandle();

export function LeaveWorkspaceDialog() {
  const workspace = useWorkspace();
  const navigate = workspaceRoute.useNavigate();
  const exitToast = useExitToast();

  const [leaveResult, leaveWorkspace] = useWorkspaceAtom(
    leaveWorkspaceMutation,
    { mode: "promiseExit" }
  );

  const handleLeave = async () => {
    const exit = await leaveWorkspace(LeaveWorkspaceCommand.make({}));

    exitToast(exit, {
      failure: "Couldn't leave workspace",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "You are the only owner of this workspace. Make someone else an owner first.",
      },
    });

    if (Exit.isSuccess(exit)) {
      // A full load, so no open page of this Workspace reads the Workspace list without it.
      void navigate({ to: "/", reloadDocument: true });
    }
  };

  return (
    <Dialog handle={leaveWorkspaceDialogHandle}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Leave {workspace.name}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          You lose access to this workspace. Your time entries stay. If you are
          invited again, you get your access and history back.
        </DialogBody>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost">Cancel</Button>} />
          <Button
            variant="primary"
            // Stays disabled after success, until the reload replaces the page.
            disabled={leaveResult.waiting || AsyncResult.isSuccess(leaveResult)}
            onClick={() => {
              void handleLeave();
            }}
          >
            Leave workspace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
