import { AlertDialog, createAlertDialogHandle } from "@recount/ui/alert-dialog";
import { Button } from "@recount/ui/button";
import {
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@recount/ui/dialog";
import { Exit } from "effect";
import { useEffect, useState } from "react";

import type { ActionConfirmation, ActionContext } from "#lib/action.ts";

interface ConfirmRequest {
  readonly confirmation: ActionConfirmation;
  readonly onConfirm: () => Promise<Exit.Exit<unknown, unknown>>;
  /** Settles the asker's promise with `undefined`. Does nothing once the write succeeded. */
  readonly onCancel: () => void;
}

const confirmDialogHandle = createAlertDialogHandle<ConfirmRequest>();

/** `ActionContext["confirm"]`, backed by the one `ConfirmDialog`. */
export const confirmAction: ActionContext["confirm"] = async (
  confirmation,
  write
) =>
  // oxlint-disable-next-line promise/avoid-new, effecttsgo/new-promise -- A dialog answers through callbacks, and the asker awaits one answer.
  await new Promise((resolve) => {
    confirmDialogHandle.openWithPayload({
      confirmation,
      onConfirm: async () => {
        const exit = await write();

        if (Exit.isSuccess(exit)) {
          resolve(exit);
        }

        return exit;
      },
      onCancel: () => {
        resolve(undefined);
      },
    });
  });

interface ConfirmDialogContentProps {
  readonly title: string;
  readonly confirmLabel: string;
  /** False while the question's own input is not done, such as a name typed only in part. */
  readonly canConfirm?: boolean;
  readonly onConfirm: () => Promise<Exit.Exit<unknown, unknown>>;
  readonly close: () => void;
  readonly children: React.ReactNode;
}

/**
 * Header, body and buttons of a confirmation. A feature dialog with its own body uses it too, so
 * every confirmation shows the write as pending and stays open when it fails.
 */
function ConfirmDialogContent({
  title,
  confirmLabel,
  canConfirm = true,
  onConfirm,
  close,
  children,
}: ConfirmDialogContentProps) {
  const [isPending, setIsPending] = useState(false);

  const confirm = async () => {
    setIsPending(true);

    try {
      const exit = await onConfirm();

      if (Exit.isSuccess(exit)) {
        close();
      }
    } finally {
      setIsPending(false);
    }
  };

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <DialogBody>{children}</DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost">Cancel</Button>} />
        <Button
          variant="primary"
          disabled={!canConfirm || isPending}
          onClick={() => {
            void confirm();
          }}
        >
          {confirmLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

interface ConfirmQuestionProps {
  readonly request: ConfirmRequest;
}

function ConfirmQuestion({ request }: ConfirmQuestionProps) {
  // The question leaves the screen when it closes or another replaces it. Unanswered, it settles.
  useEffect(() => request.onCancel, [request]);

  return (
    <ConfirmDialogContent
      title={request.confirmation.title}
      confirmLabel={request.confirmation.confirmLabel}
      onConfirm={async () => await request.onConfirm()}
      close={() => {
        confirmDialogHandle.close();
      }}
    >
      <DialogDescription>{request.confirmation.description}</DialogDescription>
    </ConfirmDialogContent>
  );
}

/** The plain confirmation of every action. Mounted once, in the Workspace layout. */
export function ConfirmDialog() {
  return (
    <AlertDialog handle={confirmDialogHandle}>
      {({ payload }) =>
        payload !== undefined && <ConfirmQuestion request={payload} />
      }
    </AlertDialog>
  );
}
