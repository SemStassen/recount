import type { ClientId } from "@recount/kernel";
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

import { deleteClientMutation } from "#/atoms/clients.ts";
import { useWorkspaceAtomSet } from "#/atoms/workspace-scope.tsx";

export const deleteClientDialogHandle = DialogCreateHandle<ClientId>();

export function DeleteClientDialog() {
  const deleteClient = useWorkspaceAtomSet(deleteClientMutation, {
    mode: "promiseExit",
  });

  const handleDeleteClient = async (id: ClientId) => {
    const exit = await deleteClient({
      payload: {
        id,
      },
    });

    Exit.match(exit, {
      onSuccess: () => {
        deleteClientDialogHandle.close();
      },
      onFailure: () => {
        console.error("Delete client failure");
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
                onClick={async () => {
                  await handleDeleteClient(payload);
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
