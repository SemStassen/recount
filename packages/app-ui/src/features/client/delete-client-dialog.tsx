import { DeleteClientCommand } from "@recount/domain/client";
import type { ClientId } from "@recount/kernel";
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

import { usePushCommand } from "#hooks/use-push-command.ts";
import { failureMessage } from "#lib/failure-message.ts";

export const deleteClientDialogHandle = createDialogHandle<ClientId>();

export function DeleteClientDialog() {
  const toastManager = useToastManager();

  const pushCommand = usePushCommand();

  const handleDeleteClient = async (id: ClientId) => {
    const exit = await pushCommand(
      DeleteClientCommand.make({
        input: {
          id,
        },
      })
    );

    Exit.match(exit, {
      onSuccess: () => {
        deleteClientDialogHandle.close();
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't delete client",
          description: failureMessage(cause, {
            "client/ClientInUseError":
              "This client has projects. Archive it instead.",
            "client/ClientNotFoundError": "This client no longer exists.",
          }),
        });
      },
    });
  };

  return (
    <Dialog handle={deleteClientDialogHandle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete client</DialogTitle>
          </DialogHeader>
          <DialogBody>Deleted clients are permanently lost.</DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                onClick={() => {
                  void handleDeleteClient(payload);
                }}
              >
                Delete client
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
