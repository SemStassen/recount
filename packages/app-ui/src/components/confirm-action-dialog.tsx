import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  createDialogHandle,
} from "@recount/ui/dialog";
import { Exit } from "effect";
import { useState } from "react";

import { useActionContext } from "#hooks/use-action-context.ts";
import type { ActionContext, ActionResult, BoundAction } from "#lib/action.ts";

const confirmActionDialogHandle = createDialogHandle<BoundAction>();

/** Runs the action, or opens the confirm dialog first when the action asks for one. */
export function startAction(
  action: BoundAction,
  context: ActionContext
): ActionResult {
  if (action.confirmation !== undefined) {
    confirmActionDialogHandle.openWithPayload(action);

    return undefined;
  }

  return action.run(context);
}

/** The one confirm dialog for every action. It stays open when the write fails, so the person can retry. */
export function ConfirmActionDialog() {
  const context = useActionContext();
  const [isPending, setIsPending] = useState(false);

  const confirm = async (action: BoundAction) => {
    setIsPending(true);
    const exit = await action.run(context);
    setIsPending(false);

    if (exit === undefined || Exit.isSuccess(exit)) {
      confirmActionDialogHandle.close();
    }
  };

  return (
    <Dialog handle={confirmActionDialogHandle}>
      {({ payload }) =>
        payload?.confirmation !== undefined && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{payload.confirmation.title}</DialogTitle>
            </DialogHeader>
            <DialogBody>{payload.confirmation.description}</DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <Button
                variant="primary"
                disabled={isPending}
                onClick={() => {
                  void confirm(payload);
                }}
              >
                {payload.confirmation.confirmLabel}
              </Button>
            </DialogFooter>
          </DialogContent>
        )
      }
    </Dialog>
  );
}
