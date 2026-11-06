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
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

export const deleteClientDialogHandle = createDialogHandle<ClientId>();

const clientRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/clients/$clientId/"
);

export function DeleteClientDialog() {
  const navigate = clientRoute.useNavigate();

  const exitToast = useExitToast();

  const { pushCommands, isPending } = usePushCommands();

  const handleDeleteClient = async (id: ClientId) => {
    const exit = await pushCommands([
      DeleteClientCommand.make({
        input: {
          id,
        },
      }),
    ]);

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
