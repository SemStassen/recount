import { DeleteProjectCommand } from "@recount/domain/project";
import type { ProjectId } from "@recount/kernel";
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
import { Exit } from "effect";

import { usePushCommand } from "#hooks/use-push-command.ts";
import { failureMessage } from "#lib/failure-message.ts";

export const deleteProjectDialogHandle = createDialogHandle<ProjectId>();

export function DeleteProjectDialog() {
  const toastManager = useToastManager();

  const pushCommand = usePushCommand();

  const handleDeleteProject = async (id: ProjectId) => {
    const exit = await pushCommand(
      DeleteProjectCommand.make({
        input: {
          id,
        },
      })
    );

    Exit.match(exit, {
      onSuccess: () => {
        deleteProjectDialogHandle.close();
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't delete project",
          description: failureMessage(cause, {
            "project/ProjectInUseError":
              "This project has time entries. Archive it instead.",
            "project/ProjectNotFoundError": "This project no longer exists.",
          }),
        });
      },
    });
  };

  return (
    <Dialog handle={deleteProjectDialogHandle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete project</DialogTitle>
          </DialogHeader>
          <DialogBody>Deleted projects are permanently lost.</DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                onClick={() => {
                  void handleDeleteProject(payload);
                }}
              >
                Delete project
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
