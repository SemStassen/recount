import { AlertDialog } from "@recount/ui/alert-dialog";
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
import { Effect } from "effect";
import { createContext, use, useMemo, useState } from "react";
import type { ReactNode } from "react";

import type { ActionConfirmation, Confirm } from "#runtime/action-services.ts";

interface ConfirmQuestion {
  readonly confirmation: ActionConfirmation;
  readonly answer: (isConfirmed: boolean) => void;
}

const ConfirmDialogContext = createContext<Confirm["Service"] | null>(null);

interface ConfirmDialogProviderProps {
  readonly children: ReactNode;
}

export function ConfirmDialogProvider({
  children,
}: ConfirmDialogProviderProps) {
  const [question, setQuestion] = useState<ConfirmQuestion | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const confirm = useMemo<Confirm["Service"]>(
    () => ({
      ask: (confirmation) =>
        Effect.callback<boolean>((resume) => {
          setQuestion({
            confirmation,
            answer: (isConfirmed) => {
              resume(Effect.succeed(isConfirmed));
            },
          });
          setIsOpen(true);

          return Effect.sync(() => {
            setIsOpen(false);
          });
        }),
    }),
    []
  );

  return (
    <ConfirmDialogContext value={confirm}>
      {children}
      <AlertDialog
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);

          if (!open) {
            question?.answer(false);
          }
        }}
      >
        {question !== null && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{question.confirmation.title}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <DialogDescription>
                {question.confirmation.description}
              </DialogDescription>
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <Button
                variant="destructive"
                onClick={() => {
                  question.answer(true);
                  setIsOpen(false);
                }}
              >
                {question.confirmation.confirmLabel}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </AlertDialog>
    </ConfirmDialogContext>
  );
}

export const useConfirmDialog = (): Confirm["Service"] => {
  const confirm = use(ConfirmDialogContext);

  if (confirm === null) {
    throw new Error("The confirm dialog has not been provided.");
  }

  return confirm;
};
