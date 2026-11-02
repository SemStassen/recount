import type { EventEmitter } from "node:events";

import { Effect, Exit, Fiber, FiberSet, Scope } from "effect";

/** Owns document events, request scopes, and replacement cleanup for one window at a time. */
export const acquireRendererRequestOwner = Effect.gen(function* () {
  const owner = yield* Effect.scope;
  const dispatch = yield* FiberSet.makeRuntime();
  let current: Scope.Closeable | undefined;
  let closing: Fiber.Fiber<void> | undefined;
  let detach: (() => void) | undefined;

  const changeDocument = (shouldOpen: boolean) => {
    const previous = current;
    const preceding = closing;
    // Electron may deliver another IPC invocation before asynchronous cleanup ends.
    // Assign its owner immediately, then make new work wait for old work to finish.
    current = shouldOpen ? Scope.forkUnsafe(owner) : undefined;
    closing = dispatch(
      Effect.gen(function* () {
        if (preceding !== undefined) {
          yield* Fiber.join(preceding);
        }

        if (previous !== undefined) {
          yield* Scope.close(previous, Exit.void);
        }
      }).pipe(Effect.uninterruptible)
    );
  };

  yield* Effect.addFinalizer(() => Effect.sync(() => detach?.()));

  return {
    attach: (contents: Pick<EventEmitter, "on" | "removeListener">) => {
      detach?.();
      changeDocument(true);
      let isNavigationPending = false;

      const navigation = (
        details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>
      ) => {
        if (details.isMainFrame && !details.isSameDocument) {
          isNavigationPending = true;
          changeDocument(false);
        }
      };

      const committed = () => {
        isNavigationPending = false;
        changeDocument(true);
      };

      const stopped = () => {
        // A cancelled navigation can leave the old document alive. An individual
        // navigation failure may belong to a superseded load, so wait for all loads.
        if (isNavigationPending) {
          isNavigationPending = false;
          changeDocument(true);
        }
      };

      const lost = () => {
        isNavigationPending = false;
        changeDocument(false);
      };

      const destroyed = () => {
        lost();
        detach?.();
      };

      contents.on("did-start-navigation", navigation);
      contents.on("did-navigate", committed);
      contents.on("did-stop-loading", stopped);
      contents.on("render-process-gone", lost);
      contents.on("destroyed", destroyed);
      detach = () => {
        contents.removeListener("did-start-navigation", navigation);
        contents.removeListener("did-navigate", committed);
        contents.removeListener("did-stop-loading", stopped);
        contents.removeListener("render-process-gone", lost);
        contents.removeListener("destroyed", destroyed);
        detach = undefined;
      };
    },
    run: <A, E>(operation: Effect.Effect<A, E>): Effect.Effect<A, E> => {
      // Bind at dispatch, even when the caller delays running the returned Effect.
      const document = current;
      const preceding = closing;

      if (document === undefined) {
        return Effect.interrupt;
      }

      return Effect.gen(function* () {
        if (preceding !== undefined) {
          yield* Fiber.join(preceding);
        }

        if (current !== document) {
          return yield* Effect.interrupt;
        }

        return yield* Effect.acquireUseRelease(
          operation.pipe(Effect.interruptible, Effect.forkIn(document)),
          Fiber.join,
          Fiber.interrupt
        );
      });
    },
  };
});
