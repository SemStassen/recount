import type { ProjectId } from "@recount/kernel";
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
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { deleteProjectMutation } from "#atoms/projects.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

export const deleteProjectDialogHandle = DialogCreateHandle<ProjectId>();

export function DeleteProjectDialog() {
  const toastManager = useToastManager();

  const deleteProject = useWorkspaceAtomSet(deleteProjectMutation, {
    mode: "promiseExit",
  });

  const handleDeleteProject = async (id: ProjectId) => {
    const exit = await deleteProject({
      id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteProjectDialogHandle.close();
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't delete project",
          description: failureMessage(cause, {
            "rpc/v1/ProjectInUseError":
              "This project has time entries. Archive it instead.",
            "rpc/v1/ProjectNotFoundError": "This project no longer exists.",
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
