import { useAtom } from "@effect/atom-react";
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
import { Effect, Exit, Layer } from "effect";
import { Atom } from "effect/reactivity";
import { useEffect } from "react";

import { Confirm } from "#runtime/action-services.ts";
import type { ActionConfirmation } from "#runtime/action-services.ts";

interface ConfirmRequest {
  readonly confirmation: ActionConfirmation;
  readonly write: Effect.Effect<Exit.Exit<unknown, unknown>>;
  readonly onClose: () => void;
}

const confirmDialogHandle = createAlertDialogHandle<ConfirmRequest>();

// oxlint-disable-next-line recount/no-atom-in-component -- The dialog mounts once and owns this write, so the atom stays private to it.
const confirmWriteAtom = Atom.fn((write: ConfirmRequest["write"]) =>
  Effect.uninterruptible(write)
);

export const confirmDialogLayer = Layer.succeed(Confirm, {
  ask: Effect.fnUntraced(function* <A, E, R>(
    confirmation: ActionConfirmation,
    write: Effect.Effect<Exit.Exit<A, E>, never, R>
  ) {
    const context = yield* Effect.context<R>();

    yield* Effect.callback((resume) => {
      confirmDialogHandle.openWithPayload({
        confirmation,
        write: write.pipe(
          Effect.tap((exit) =>
            Exit.isSuccess(exit)
              ? Effect.sync(() => {
                  confirmDialogHandle.close();
                })
              : Effect.void
          ),
          Effect.provideContext(context)
        ),
        onClose: () => {
          resume(Effect.void);
        },
      });

      return Effect.sync(() => {
        confirmDialogHandle.close();
      });
    });
  }),
});

interface ConfirmDialogContentProps {
  readonly title: string;
  readonly confirmLabel: string;
  readonly canConfirm?: boolean;
  readonly isPending: boolean;
  readonly onConfirm: () => void;
  readonly children: React.ReactNode;
}

function ConfirmDialogContent({
  title,
  confirmLabel,
  canConfirm = true,
  isPending,
  onConfirm,
  children,
}: ConfirmDialogContentProps) {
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
          onClick={onConfirm}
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
  const [result, runWrite] = useAtom(confirmWriteAtom);

  useEffect(() => request.onClose, [request]);

  return (
    <ConfirmDialogContent
      title={request.confirmation.title}
      confirmLabel={request.confirmation.confirmLabel}
      isPending={result.waiting}
      onConfirm={() => {
        runWrite(request.write);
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
