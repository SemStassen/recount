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
import { Exit } from "effect";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export const deleteProjectDialogHandle = createDialogHandle<ProjectId>();

export function DeleteProjectDialog() {
  const exitToast = useExitToast();

  const pushCommands = usePushCommands();

  const handleDeleteProject = async (id: ProjectId) => {
    const exit = await pushCommands([
      DeleteProjectCommand.make({
        input: {
          id,
        },
      }),
    ]);

    exitToast(exit, {
      failure: "Couldn't delete project",
      errorMessages: {
        "project/ProjectInUseError":
          "This project has time entries. Archive it instead.",
        "project/ProjectNotFoundError": "This project no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      deleteProjectDialogHandle.close();
    }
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
