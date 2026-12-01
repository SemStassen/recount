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
import { Effect } from "effect";
import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import type { ConfirmationPrompt } from "#runtime/ui-services.ts";

interface ConfirmQuestion {
  readonly confirmation: ConfirmationPrompt;
  readonly answer: (isConfirmed: boolean) => void;
}

interface ConfirmAnswer {
  readonly isConfirmed: boolean;
  readonly close: Effect.Effect<void>;
}

interface ConfirmDialog {
  readonly ask: (
    confirmation: ConfirmationPrompt
  ) => Effect.Effect<ConfirmAnswer>;
}

type ConfirmDialogState =
  | { readonly status: "closed"; readonly question: ConfirmQuestion | null }
  | { readonly status: "asking"; readonly question: ConfirmQuestion }
  | { readonly status: "pending"; readonly question: ConfirmQuestion };

const ConfirmDialogContext = createContext<ConfirmDialog | null>(null);

interface ConfirmDialogProviderProps {
  readonly children: ReactNode;
}

export function ConfirmDialogProvider({
  children,
}: ConfirmDialogProviderProps) {
  const [state, setState] = useState<ConfirmDialogState>({
    status: "closed",
    question: null,
  });

  const unanswered = useRef<ConfirmQuestion | null>(null);

  useEffect(
    () => () => {
      unanswered.current?.answer(false);
    },
    []
  );

  const confirmDialog = useMemo<ConfirmDialog>(
    () => ({
      ask: (confirmation) =>
        Effect.callback<ConfirmAnswer>((resume) => {
          const close = Effect.sync(() => {
            if (unanswered.current === asked) {
              unanswered.current = null;
            }

            setState((current) =>
              current.question === asked
                ? { status: "closed", question: current.question }
                : current
            );
          });

          const asked: ConfirmQuestion = {
            confirmation,
            answer: (isConfirmed) => {
              if (unanswered.current !== asked) {
                return;
              }

              unanswered.current = null;

              setState(
                isConfirmed
                  ? { status: "pending", question: asked }
                  : { status: "closed", question: asked }
              );

              resume(Effect.succeed({ isConfirmed, close }));
            },
          };

          unanswered.current?.answer(false);
          unanswered.current = asked;
          setState({ status: "asking", question: asked });

          return close;
        }),
    }),
    []
  );

  const isPending = state.status === "pending";

  return (
    <ConfirmDialogContext value={confirmDialog}>
      {children}
      <AlertDialog
        open={state.status !== "closed"}
        onOpenChange={(isOpen) => {
          if (isOpen || state.status === "closed") {
            return;
          }

          if (state.status === "pending") {
            setState({ status: "closed", question: state.question });
          } else {
            state.question.answer(false);
          }
        }}
      >
        {state.question !== null && (
          <AlertDialogContent>
            <HotkeysProvider scope="confirm-dialog" exclusive={true}>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {state.question.confirmation.title}
                </AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                <AlertDialogDescription>
                  {state.question.confirmation.description}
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
                      state.question.answer(true);
                    }
                  }}
                >
                  {state.question.confirmation.confirmLabel}
                </Button>
              </AlertDialogFooter>
            </HotkeysProvider>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </ConfirmDialogContext>
  );
}

export const useConfirmDialog = (): ConfirmDialog => {
  const confirmDialog = use(ConfirmDialogContext);

  if (confirmDialog === null) {
    throw new Error("The confirm dialog has not been provided.");
  }

  return confirmDialog;
};
