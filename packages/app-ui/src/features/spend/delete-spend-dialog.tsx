import { DeleteSpendCommand } from "@recount/domain/spend";
import type { SpendId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  createDialogHandle,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Exit } from "effect";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";

export const deleteSpendDialogHandle = createDialogHandle<SpendId>();

export function DeleteSpendDialog() {
  const exitToast = useExitToast();
  const { mutate, isPending } = useMutate();

  const handleDelete = async (id: SpendId) => {
    const exit = await mutate(DeleteSpendCommand.make({ spendId: id }));

    exitToast(exit, {
      failure: "Couldn't delete spend",
      errorMessages: {
        "spend/SpendNotFoundError": "This spend no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      deleteSpendDialogHandle.close();
    }
  };

  return (
    <Dialog handle={deleteSpendDialogHandle}>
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
