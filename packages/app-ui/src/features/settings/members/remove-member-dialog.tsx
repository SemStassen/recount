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

import { removeWorkspaceMemberMutation } from "#atoms/workspace-members.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";

interface RemoveMemberPayload {
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly username: string;
}

export const removeMemberDialogHandle =
  createDialogHandle<RemoveMemberPayload>();

export function RemoveMemberDialog() {
  const exitToast = useExitToast();

  const [removeResult, removeMember] = useWorkspaceAtom(
    removeWorkspaceMemberMutation,
    { mode: "promiseExit" }
  );

  const handleRemove = async ({ workspaceMemberId }: RemoveMemberPayload) => {
    const exit = await removeMember({ workspaceMemberId });

    exitToast(exit, {
      failure: "Couldn't remove member",
      errorMessages: {
        "rpc/v1/LastWorkspaceOwnerError":
          "A workspace needs an owner, so its last owner can't be removed.",
        "rpc/v1/WorkspaceMemberNotFoundError": "This member no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      removeMemberDialogHandle.close();
    }
  };

  return (
    <Dialog handle={removeMemberDialogHandle}>
      {({ payload }) =>
        payload && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove {payload.username}</DialogTitle>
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
                disabled={removeResult.waiting}
                onClick={() => {
                  void handleRemove(payload);
                }}
              >
                Remove member
              </Button>
            </DialogFooter>
          </DialogContent>
        )
      }
    </Dialog>
  );
}
