import type { IntegrationId } from "@recount/kernel";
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

import { deleteIntegrationMutation } from "#atoms/integrations.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

export const deleteIntegrationDialogHandle =
  createDialogHandle<IntegrationId>();

export function DeleteIntegrationDialog() {
  const toastManager = useToastManager();

  const deleteIntegration = useWorkspaceAtomSet(deleteIntegrationMutation, {
    mode: "promiseExit",
  });

  const handleDeleteIntegration = async (id: IntegrationId) => {
    const exit = await deleteIntegration({
      id,
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteIntegrationDialogHandle.close();
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't delete integration",
          description: failureMessage(cause, {
            "rpc/v1/IntegrationNotFoundError":
              "This integration no longer exists.",
          }),
        });
      },
    });
  };

  return (
    <Dialog handle={deleteIntegrationDialogHandle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disconnect integration</DialogTitle>
          </DialogHeader>
          <DialogBody>
            Remove this connection and its credentials. Reconnecting the same
            source will recognize existing imports.
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                onClick={() => {
                  void handleDeleteIntegration(payload);
                }}
              >
                Disconnect integration
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
