import { useAtomSet } from "@effect/atom-react";
import type { ProjectId, WorkspaceId } from "@recount/kernel";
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

import { deleteProjectMutation } from "#/atoms/project-atoms.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

export const deleteProjectDialogHandle = DialogCreateHandle<ProjectId>();

interface DeleteProjectDialogProps {
  workspaceId: WorkspaceId;
}

export function DeleteProjectDialog({ workspaceId }: DeleteProjectDialogProps) {
  const rpc = workspaceRpc(workspaceId);

  const deleteProject = useAtomSet(deleteProjectMutation, {
    mode: "promiseExit",
  });

  const handleDeleteProject = async (id: ProjectId) => {
    const exit = await deleteProject({
      payload: {
        id,
      },
      headers: rpc.headers,
      reactivityKeys: rpc.reactivityKeys([]),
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
