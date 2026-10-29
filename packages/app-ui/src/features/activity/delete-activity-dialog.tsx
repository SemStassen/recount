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
import { useToastManager } from "@recount/ui/toast";
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { usePushCommand } from "#hooks/use-push-command.ts";
import { failureMessage } from "#lib/failure-message.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export const deleteActivityDialogHandle = createDialogHandle<ActivityId>();

export function DeleteActivityDialog() {
  const navigate = workspaceRoute.useNavigate();

  const toastManager = useToastManager();

  const pushCommand = usePushCommand();

  const handleDeleteActivity = async (id: ActivityId) => {
    const exit = await pushCommand(
      DeleteActivityCommand.make({
        input: {
          id,
        },
      })
    );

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
            "activity/ActivityInUseError":
              "This activity has time entries. Archive it instead.",
            "activity/ActivityNotFoundError": "This activity no longer exists.",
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
