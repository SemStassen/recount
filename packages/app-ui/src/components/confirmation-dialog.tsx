import { useAtom } from "@effect/atom-react";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@recount/ui/alert-dialog";
import { Button } from "@recount/ui/button";
import { HotkeysProvider } from "@tanstack/react-hotkeys";

import { confirmationDialogAtom } from "#runtime/confirmation.ts";

import { PendingLabel } from "./pending-label.tsx";

export function ConfirmationDialog() {
  const [state, setState] = useAtom(confirmationDialogAtom);
  const isPending = state.kind === "pending";

  return (
    <AlertDialog
      open={state.kind !== "closed"}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setState({ kind: "closed", question: state.question });
        }
      }}
    >
      {state.question !== null && (
        <AlertDialogContent>
          <HotkeysProvider scope="confirmation-dialog" exclusive={true}>
            <AlertDialogHeader>
              <AlertDialogTitle>{state.question.title}</AlertDialogTitle>
            </AlertDialogHeader>
            <AlertDialogBody>
              <AlertDialogDescription>
                {state.question.description}
              </AlertDialogDescription>
            </AlertDialogBody>
            <AlertDialogFooter>
              <AlertDialogClose
                render={
                  <Button variant="ghost">
                    {isPending ? "Close" : "Cancel"}
                  </Button>
                }
              />
              <Button
                variant="destructive"
                aria-busy={isPending}
                onClick={() => {
                  if (state.kind === "asking") {
                    setState({ kind: "pending", question: state.question });
                  }
                }}
              >
                <PendingLabel isPending={isPending}>
                  {state.question.confirmLabel}
                </PendingLabel>
              </Button>
            </AlertDialogFooter>
          </HotkeysProvider>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
