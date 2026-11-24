import { SuspendWorkspaceMemberCommand } from "@recount/domain/workspace-member";
import type { WorkspaceMemberId } from "@recount/kernel";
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

import { suspendWorkspaceMemberMutation } from "#atoms/workspace-member.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/use-workspace-atom.ts";

interface SuspendWorkspaceMemberPayload {
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly username: string;
}

export const suspendWorkspaceMemberDialogHandle =
  createDialogHandle<SuspendWorkspaceMemberPayload>();

export function SuspendWorkspaceMemberDialog() {
  const exitToast = useExitToast();

  const [suspendResult, suspendMember] = useWorkspaceAtom(
    suspendWorkspaceMemberMutation,
    { mode: "promiseExit" }
  );

  const handleSuspend = async ({
    workspaceMemberId,
  }: SuspendWorkspaceMemberPayload) => {
    const exit = await suspendMember(
      SuspendWorkspaceMemberCommand.make({ workspaceMemberId })
    );

    exitToast(exit, {
      failure: "Couldn't suspend member",
      errorMessages: {
        "workspace-member/WorkspaceMemberNotFoundError":
          "This member no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      suspendWorkspaceMemberDialogHandle.close();
    }
  };

  return (
    <Dialog handle={suspendWorkspaceMemberDialogHandle}>
      {({ payload }) =>
        payload && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Suspend {payload.username}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              {payload.username} loses access to this workspace. Their time
              entries stay. Inviting them again gives back their access and
              history.
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <Button
                variant="primary"
                disabled={suspendResult.waiting}
                onClick={() => {
                  void handleSuspend(payload);
                }}
              >
                Suspend member
              </Button>
            </DialogFooter>
          </DialogContent>
        )
      }
    </Dialog>
  );
}
