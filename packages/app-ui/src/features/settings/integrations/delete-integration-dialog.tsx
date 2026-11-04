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
import { Exit } from "effect";

import { deleteIntegrationMutation } from "#atoms/integrations.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";

export const deleteIntegrationDialogHandle =
  createDialogHandle<IntegrationId>();

export function DeleteIntegrationDialog() {
  const exitToast = useExitToast();

  const deleteIntegration = useWorkspaceAtomSet(deleteIntegrationMutation, {
    mode: "promiseExit",
  });

  const handleDeleteIntegration = async (id: IntegrationId) => {
    const exit = await deleteIntegration({
      id,
    });

    exitToast(exit, {
      failure: "Couldn't delete integration",
      errorMessages: {
        "rpc/v1/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      deleteIntegrationDialogHandle.close();
    }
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
