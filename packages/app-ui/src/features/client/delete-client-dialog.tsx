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
import { Exit } from "effect";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { workspaceRoute } from "#lib/workspace-route.ts";

export const deleteClientDialogHandle = createDialogHandle<ClientId>();

export function DeleteClientDialog() {
  const navigate = workspaceRoute.useNavigate();

  const exitToast = useExitToast();

  const { mutate, isPending } = useMutate();

  const handleDeleteClient = async (id: ClientId) => {
    const exit = await mutate(
      DeleteClientCommand.make({
        clientId: id,
      })
    );

    exitToast(exit, {
      failure: "Couldn't delete client",
      errorMessages: {
        "client/ClientInUseError":
          "This client has projects. Archive it instead.",
        "client/ClientNotFoundError": "This client no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      deleteClientDialogHandle.close();
      void navigate({ to: "/$workspaceSlug/clients" });
    }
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
                disabled={isPending}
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
