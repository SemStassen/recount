import type { ActivityId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  DialogCreateHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { deleteActivityMutation } from "#atoms/activities.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";

const workspaceRoute = getRouteApi("/_app/_ready/$workspaceSlug");

export const deleteActivityDialogHandle = DialogCreateHandle<ActivityId>();

export function DeleteActivityDialog() {
  const navigate = workspaceRoute.useNavigate();

  const deleteActivity = useWorkspaceAtomSet(deleteActivityMutation, {
    mode: "promiseExit",
  });

  const handleDeleteActivity = async (id: ActivityId) => {
    const exit = await deleteActivity({
      payload: {
        id,
      },
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteActivityDialogHandle.close();
        void navigate({ to: "/$workspaceSlug/activities" });
      },
      onFailure: () => {
        console.error("Delete activity failure");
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
                onClick={async () => {
                  await handleDeleteActivity(payload);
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
