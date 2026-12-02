import { Deferred, Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

export interface ConfirmationQuestion {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

export type ConfirmationDialogState =
  | {
      readonly status: "closed";
      readonly question: ConfirmationQuestion | null;
    }
  | { readonly status: "asking"; readonly question: ConfirmationQuestion }
  | { readonly status: "pending"; readonly question: ConfirmationQuestion };

export const confirmationDialogAtom = Atom.make<ConfirmationDialogState>({
  status: "closed",
  question: null,
}).pipe(Atom.keepAlive);

export const askConfirmation = Effect.fnUntraced(function* (
  question: ConfirmationQuestion
) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      atomRegistry.set(confirmationDialogAtom, { status: "asking", question });
    }),
    () =>
      Effect.sync(() => {
        atomRegistry.update(
          confirmationDialogAtom,
          (state): ConfirmationDialogState =>
            state.question === question ? { status: "closed", question } : state
        );
      })
  );

  const answer = yield* Deferred.make<boolean>();

  yield* Effect.acquireRelease(
    Effect.sync(() =>
      atomRegistry.subscribe(
        confirmationDialogAtom,
        (state) => {
          if (state.question !== question || state.status === "closed") {
            Deferred.doneUnsafe(answer, Effect.succeed(false));
          } else if (state.status === "pending") {
            Deferred.doneUnsafe(answer, Effect.succeed(true));
          }
        },
        { immediate: true }
      )
    ),
    (unsubscribe) => Effect.sync(unsubscribe)
  );

  return yield* Deferred.await(answer);
});
