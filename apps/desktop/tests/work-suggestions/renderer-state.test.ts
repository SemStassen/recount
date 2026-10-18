import { expect, it } from "@effect/vitest";
import { Context, Deferred, Effect, Layer } from "effect";
import { AtomRegistry } from "effect/reactivity";

import {
  cancelWorkSuggestions,
  generateWorkSuggestions,
  workSuggestionsAtom,
} from "../../../../packages/app-ui/src/features/time-tracking/work-suggestions/work-suggestions-state.ts";
import { WorkSuggestionGeneration } from "../../src/application/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/application/main/work-suggestions/work-suggestion-host.ts";

it.live(
  "waits for real host cleanup before admitting replacement generation",
  () =>
    Effect.gen(function* () {
      const registry = AtomRegistry.make();
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          registry.dispose();
        })
      );
      const entered = yield* Deferred.make<boolean>();
      const cleaning = yield* Deferred.make<boolean>();
      const release = yield* Deferred.make<boolean>();
      let attempts = 0;

      const hostContext = yield* Layer.build(
        WorkSuggestionHost.layer.pipe(
          Layer.provide(
            Layer.succeed(WorkSuggestionGeneration, {
              generate: (request) => {
                attempts += 1;

                if (attempts > 1) {
                  return Effect.succeed({
                    runId: request.runId,
                    start: request.start,
                    end: request.end,
                    suggestions: [],
                    gaps: [],
                    observationCount: 0,
                  });
                }

                return Deferred.succeed(entered, true).pipe(
                  Effect.andThen(Effect.never),
                  Effect.ensuring(
                    Deferred.succeed(cleaning, true).pipe(
                      Effect.andThen(Deferred.await(release))
                    )
                  )
                );
              },
            })
          )
        )
      );

      const host = Context.get(hostContext, WorkSuggestionHost);

      const request = { start: 0, end: 1000, projects: [], activities: [] };
      const first = generateWorkSuggestions(registry, host, request);
      yield* Deferred.await(entered);
      const cancellation = cancelWorkSuggestions(registry, host);
      yield* Deferred.await(cleaning);

      yield* Effect.promise(async () => {
        await generateWorkSuggestions(registry, host, request);
        expect(attempts).toBe(1);
        expect(registry.get(workSuggestionsAtom).generation.kind).toBe(
          "cancelling"
        );
      }).pipe(Effect.ensuring(Deferred.succeed(release, true)));

      yield* Effect.promise(async () => {
        await cancellation;
        // Do not await the old renderer response before checking acknowledgement.
        await generateWorkSuggestions(registry, host, request);
        expect(attempts).toBe(2);
        await first;
        expect(registry.get(workSuggestionsAtom).generation).toStrictEqual({
          kind: "idle",
        });
      });
    }).pipe(Effect.scoped)
);
