import { DeleteSpendCommand } from "@recount/domain/spend";
import type { SpendId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import type { createDialogHandle } from "@recount/ui/dialog";
import { Exit } from "effect";

import { useExitToast } from "#hooks/use-exit-toast.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

interface DeleteSpendDialogProps {
  readonly handle: ReturnType<typeof createDialogHandle<SpendId>>;
}

export function DeleteSpendDialog({ handle }: DeleteSpendDialogProps) {
  const exitToast = useExitToast();
  const { pushCommands, isPending } = usePushCommands();

  const handleDelete = async (id: SpendId) => {
    const exit = await pushCommands([
      DeleteSpendCommand.make({ input: { id } }),
    ]);

    exitToast(exit, {
      failure: "Couldn't delete spend",
      errorMessages: {
        "spend/SpendNotFoundError": "This spend no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      handle.close();
    }
  };

  return (
    <Dialog handle={handle}>
      {({ payload }) => (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete spend</DialogTitle>
          </DialogHeader>
          <DialogBody>
            Budgets no longer count it. Deleted spend is permanently lost.
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost">Cancel</Button>} />
            {payload && (
              <Button
                variant="primary"
                disabled={isPending}
                onClick={() => {
                  void handleDelete(payload);
                }}
              >
                Delete spend
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
