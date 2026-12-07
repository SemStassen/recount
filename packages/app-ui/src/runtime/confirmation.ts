import { Deferred, Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

export interface ConfirmationQuestion {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

export type ConfirmationDialogState =
  | {
      readonly kind: "closed";
      readonly question: ConfirmationQuestion | null;
    }
  | { readonly kind: "asking"; readonly question: ConfirmationQuestion }
  | { readonly kind: "pending"; readonly question: ConfirmationQuestion };

export const confirmationDialogAtom = Atom.make<ConfirmationDialogState>({
  kind: "closed",
  question: null,
}).pipe(Atom.keepAlive);

export const askConfirmation = Effect.fnUntraced(function* (
  question: ConfirmationQuestion
) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      atomRegistry.set(confirmationDialogAtom, { kind: "asking", question });
    }),
    () =>
      Effect.sync(() => {
        atomRegistry.update(
          confirmationDialogAtom,
          (state): ConfirmationDialogState =>
            state.question === question ? { kind: "closed", question } : state
        );
      })
  );

  const answer = yield* Deferred.make<boolean>();

  yield* Effect.acquireRelease(
    Effect.sync(() =>
      atomRegistry.subscribe(
        confirmationDialogAtom,
        (state) => {
          if (state.question !== question || state.kind === "closed") {
            Deferred.doneUnsafe(answer, Effect.succeed(false));
          } else if (state.kind === "pending") {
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
