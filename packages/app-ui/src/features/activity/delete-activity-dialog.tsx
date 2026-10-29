import type { ActivityId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  createDialogHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { useToastManager } from "@recount/ui/toast";
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { deleteActivityMutation } from "#atoms/activities.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export const deleteActivityDialogHandle = createDialogHandle<ActivityId>();

export function DeleteActivityDialog() {
  const navigate = workspaceRoute.useNavigate();

  const toastManager = useToastManager();

  const deleteActivity = useWorkspaceAtomSet(deleteActivityMutation, {
    mode: "promiseExit",
  });

  const handleDeleteActivity = async (id: ActivityId) => {
    const exit = await deleteActivity({
      id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteActivityDialogHandle.close();
        void navigate({ to: "/$workspaceSlug/activities" });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't delete activity",
          description: failureMessage(cause, {
            "rpc/v1/ActivityInUseError":
              "This activity has time entries. Archive it instead.",
            "rpc/v1/ActivityNotFoundError": "This activity no longer exists.",
          }),
        });
      },
    });
  };

  return (
    <Dialog handle={deleteActivityDialogHandle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete activity</DialogTitle>
          </DialogHeader>
          <DialogBody>Deleted activities are permanently lost.</DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                onClick={() => {
                  void handleDeleteActivity(payload);
                }}
              >
                Delete activity
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
