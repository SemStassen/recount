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
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

const activityRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities/$activityId/"
);

export const deleteActivityDialogHandle = createDialogHandle<ActivityId>();

export function DeleteActivityDialog() {
  const navigate = activityRoute.useNavigate();

  const exitToast = useExitToast();

  const { pushCommands, isPending } = usePushCommands();

  const handleDeleteActivity = async (id: ActivityId) => {
    const exit = await pushCommands([
      DeleteActivityCommand.make({
        input: {
          id,
        },
      }),
    ]);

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
