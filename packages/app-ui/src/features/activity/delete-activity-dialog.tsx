import { DeleteActivityCommand } from "@recount/domain/activity";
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
import { Exit } from "effect";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { workspaceRoute } from "#lib/workspace-route.ts";

export const deleteActivityDialogHandle = createDialogHandle<ActivityId>();

export function DeleteActivityDialog() {
  const navigate = workspaceRoute.useNavigate();

  const exitToast = useExitToast();

  const { mutate, isPending } = useMutate();

  const handleDeleteActivity = async (id: ActivityId) => {
    const exit = await mutate(
      DeleteActivityCommand.make({
        activityId: id,
      })
    );

    exitToast(exit, {
      failure: "Couldn't delete activity",
      errorMessages: {
        "activity/ActivityInUseError":
          "This activity has time entries. Archive it instead.",
        "activity/ActivityNotFoundError": "This activity no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      deleteActivityDialogHandle.close();
      void navigate({ to: "/$workspaceSlug/activities" });
    }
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
                disabled={isPending}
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
