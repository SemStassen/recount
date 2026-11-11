import { useAtomRefresh } from "@effect/atom-react";
import { RemoveWorkspaceMemberCommand } from "@recount/domain/workspace-member";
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
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { listWorkspacesQuery } from "#atoms/workspaces.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

interface RemoveMemberPayload {
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly username: string;
  readonly isSelf: boolean;
}

export const removeMemberDialogHandle =
  createDialogHandle<RemoveMemberPayload>();

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function RemoveMemberDialog() {
  const navigate = workspaceRoute.useNavigate();
  const exitToast = useExitToast();
  const refreshWorkspaces = useAtomRefresh(listWorkspacesQuery);

  const { pushCommands, isPending } = usePushCommands();

  const handleRemove = async ({
    workspaceMemberId,
    isSelf,
  }: RemoveMemberPayload) => {
    const exit = await pushCommands([
      RemoveWorkspaceMemberCommand.make({ input: { workspaceMemberId } }),
    ]);

    exitToast(exit, {
      failure: isSelf ? "Couldn't leave workspace" : "Couldn't remove member",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "A workspace needs an owner, so its last owner can't leave or be removed.",
        "workspace-member/WorkspaceMemberNotFoundError":
          "This member no longer exists.",
        "authorization/AuthorizationError":
          "You can only remove members whose role is not higher than yours.",
      },
    });

    if (Exit.isSuccess(exit)) {
      removeMemberDialogHandle.close();

      if (isSelf) {
        refreshWorkspaces();
        void navigate({ to: "/" });
      }
    }
  };

  return (
    <Dialog handle={removeMemberDialogHandle}>
      {({ payload }) =>
        payload && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {payload.isSelf
                  ? "Leave workspace"
                  : `Remove ${payload.username}`}
              </DialogTitle>
            </DialogHeader>
            <DialogBody>
              {payload.isSelf
                ? "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back."
                : `${payload.username} loses access to this workspace. Their time entries stay. Inviting them again gives back their access and history.`}
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <Button
                variant="primary"
                disabled={isPending}
                onClick={() => {
                  void handleRemove(payload);
                }}
              >
                {payload.isSelf ? "Leave workspace" : "Remove member"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )
      }
    </Dialog>
  );
}
