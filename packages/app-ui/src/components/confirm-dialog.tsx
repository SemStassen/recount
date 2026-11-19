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
  readonly onCancel: () => void;
}

const confirmDialogHandle = createAlertDialogHandle<ConfirmRequest>();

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
  readonly canConfirm?: boolean;
  readonly onConfirm: () => Promise<Exit.Exit<unknown, unknown>>;
  readonly close: () => void;
  readonly children: React.ReactNode;
}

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

export function ConfirmDialog() {
  return (
    <AlertDialog handle={confirmDialogHandle}>
      {({ payload }) =>
        payload !== undefined && <ConfirmQuestion request={payload} />
      }
    </AlertDialog>
  );
}
