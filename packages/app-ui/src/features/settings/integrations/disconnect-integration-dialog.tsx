import { DisconnectIntegrationCommand } from "@recount/domain/integration";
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

import { disconnectIntegrationMutation } from "#atoms/integration.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/use-workspace-atom.ts";

export const disconnectIntegrationDialogHandle =
  createDialogHandle<IntegrationId>();

export function DisconnectIntegrationDialog() {
  const exitToast = useExitToast();

  const disconnectIntegration = useWorkspaceAtomSet(
    disconnectIntegrationMutation,
    {
      mode: "promiseExit",
    }
  );

  const handleDisconnectIntegration = async (id: IntegrationId) => {
    const exit = await disconnectIntegration(
      DisconnectIntegrationCommand.make({ integrationId: id })
    );

    exitToast(exit, {
      failure: "Couldn't disconnect integration",
      errorMessages: {
        "integration/IntegrationNotFoundError":
          "This integration no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      disconnectIntegrationDialogHandle.close();
    }
  };

  return (
    <Dialog handle={disconnectIntegrationDialogHandle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disconnect integration</DialogTitle>
          </DialogHeader>
          <DialogBody>
            Its saved credentials are deleted. Imported projects stay, and
            connecting again recognizes them.
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                onClick={() => {
                  void handleDisconnectIntegration(payload);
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
