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
import { Spinner } from "@recount/ui/spinner";
import * as stylex from "@stylexjs/stylex";
import { HotkeysProvider } from "@tanstack/react-hotkeys";

import { confirmationDialogAtom } from "#runtime/confirmation.ts";

const styles = stylex.create({
  confirmLabel: {
    gap: "inherit",
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
  },
  hiddenConfirmLabel: {
    opacity: 0,
  },
  confirmSpinner: {
    inset: 0,
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
  },
});

export function ConfirmationDialog() {
  const [state, setState] = useAtom(confirmationDialogAtom);
  const isPending = state.status === "pending";

  return (
    <AlertDialog
      open={state.status !== "closed"}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          setState({ status: "closed", question: state.question });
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
                  if (state.status === "asking") {
                    setState({ status: "pending", question: state.question });
                  }
                }}
              >
                <span
                  {...stylex.props(
                    styles.confirmLabel,
                    isPending && styles.hiddenConfirmLabel
                  )}
                >
                  {state.question.confirmLabel}
                </span>
                {isPending && (
                  <span {...stylex.props(styles.confirmSpinner)}>
                    <Spinner size="sm" />
                  </span>
                )}
              </Button>
            </AlertDialogFooter>
          </HotkeysProvider>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
