import { useAtomSet } from "@effect/atom-react";
import type { IntegrationId, WorkspaceId } from "@recount/kernel";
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

import { deleteIntegrationMutation } from "#/atoms/integration-atoms.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

export const deleteIntegrationDialogHandle =
  DialogCreateHandle<IntegrationId>();

interface DeleteIntegrationDialogProps {
  workspaceId: WorkspaceId;
}

export function DeleteIntegrationDialog({
  workspaceId,
}: DeleteIntegrationDialogProps) {
  const rpc = workspaceRpc(workspaceId);

  const deleteIntegration = useAtomSet(deleteIntegrationMutation, {
    mode: "promiseExit",
  });

  const handleDeleteIntegration = async (id: IntegrationId) => {
    const exit = await deleteIntegration({
      payload: {
        id,
      },
      headers: rpc.headers,
      reactivityKeys: rpc.reactivityKeys([]),
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteIntegrationDialogHandle.close();
      },
      onFailure: () => {
        console.error("Delete integration failure");
      },
    });
  };

  return (
    <Dialog handle={deleteIntegrationDialogHandle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete integration</DialogTitle>
          </DialogHeader>
          <DialogBody>Deleted integrations are permanently lost.</DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                onClick={async () => {
                  await handleDeleteIntegration(payload);
                }}
              >
                Delete integration
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
