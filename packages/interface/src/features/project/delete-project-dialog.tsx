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
import { Exit } from "effect";

import { deleteProjectMutation } from "#/atoms/projects.ts";
import { useWorkspaceAtomSet } from "#/atoms/workspace-scope.tsx";

export const deleteProjectDialogHandle = DialogCreateHandle<ProjectId>();

export function DeleteProjectDialog() {
  const deleteProject = useWorkspaceAtomSet(deleteProjectMutation, {
    mode: "promiseExit",
  });

  const handleDeleteProject = async (id: ProjectId) => {
    const exit = await deleteProject({
      payload: {
        id,
      },
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteProjectDialogHandle.close();
      },
      onFailure: () => {
        console.error("Delete project failure");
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
                onClick={async () => {
                  await handleDeleteProject(payload);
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
