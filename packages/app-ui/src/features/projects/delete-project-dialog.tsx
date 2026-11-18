import { DeleteProjectCommand } from "@recount/domain/project";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import type { createDialogHandle } from "@recount/ui/dialog";
import { Exit } from "effect";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

interface DeleteProjectDialogProps {
  readonly handle: ReturnType<typeof createDialogHandle<ProjectId>>;
  readonly onDeleted?: () => void;
}

export function DeleteProjectDialog({
  handle,
  onDeleted,
}: DeleteProjectDialogProps) {
  const exitToast = useExitToast();

  const { pushCommands, isPending } = usePushCommands();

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
          "This project has time entries or spend. Archive it instead.",
        "project/ProjectNotFoundError": "This project no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      handle.close();
      onDeleted?.();
    }
  };

  return (
    <Dialog handle={handle}>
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
                disabled={isPending}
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
