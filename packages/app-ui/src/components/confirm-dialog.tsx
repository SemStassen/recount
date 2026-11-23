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

import type { ActionConfirmation } from "#runtime/action-services.ts";

interface ConfirmQuestion {
  readonly confirmation: ActionConfirmation;
  readonly answer: (isConfirmed: boolean) => void;
}

export interface ConfirmAnswer {
  readonly isConfirmed: boolean;
  readonly close: Effect.Effect<void>;
}

export interface ConfirmDialog {
  readonly ask: (
    confirmation: ActionConfirmation
  ) => Effect.Effect<ConfirmAnswer>;
}

interface OpenQuestion {
  readonly question: ConfirmQuestion;
  readonly isPending: boolean;
}

const ConfirmDialogContext = createContext<ConfirmDialog | null>(null);

interface ConfirmDialogProviderProps {
  readonly children: ReactNode;
}

export function ConfirmDialogProvider({
  children,
}: ConfirmDialogProviderProps) {
  const [question, setQuestion] = useState<ConfirmQuestion | null>(null);
  const [open, setOpen] = useState<OpenQuestion | null>(null);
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

            setOpen((current) => {
              if (current?.question === asked) {
                return null;
              }

              return current;
            });
          });

          const asked: ConfirmQuestion = {
            confirmation,
            answer: (isConfirmed) => {
              if (unanswered.current !== asked) {
                return;
              }

              unanswered.current = null;

              if (isConfirmed) {
                setOpen({ question: asked, isPending: true });
              } else {
                setOpen(null);
              }

              resume(Effect.succeed({ isConfirmed, close }));
            },
          };

          unanswered.current?.answer(false);
          unanswered.current = asked;
          setQuestion(asked);
          setOpen({ question: asked, isPending: false });

          return close;
        }),
    }),
    []
  );

  const isPending = open?.isPending ?? false;

  return (
    <ConfirmDialogContext value={confirmDialog}>
      {children}
      <AlertDialog
        open={open !== null}
        onOpenChange={(isOpen) => {
          if (isOpen || open === null) {
            return;
          }

          if (open.isPending) {
            setOpen(null);
          } else {
            open.question.answer(false);
          }
        }}
      >
        {question !== null && (
          <AlertDialogContent>
            <HotkeysProvider scope="confirm-dialog" exclusive={true}>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {question.confirmation.title}
                </AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                <AlertDialogDescription>
                  {question.confirmation.description}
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
                    if (open !== null && !open.isPending) {
                      open.question.answer(true);
                    }
                  }}
                >
                  {question.confirmation.confirmLabel}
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
