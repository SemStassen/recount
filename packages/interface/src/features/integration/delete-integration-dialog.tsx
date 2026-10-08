import type { IntegrationId } from "@recount/kernel";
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

import { deleteIntegrationMutation } from "#atoms/integrations.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";

export const deleteIntegrationDialogHandle =
  DialogCreateHandle<IntegrationId>();

export function DeleteIntegrationDialog() {
  const deleteIntegration = useWorkspaceAtomSet(deleteIntegrationMutation, {
    mode: "promiseExit",
  });

  const handleDeleteIntegration = async (id: IntegrationId) => {
    const exit = await deleteIntegration({
      payload: {
        id,
      },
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
                onClick={async () => {
                  await handleDeleteIntegration(payload);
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
