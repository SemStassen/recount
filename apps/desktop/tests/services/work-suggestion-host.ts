import type { Context } from "effect";
import { Effect, Layer } from "effect";

import { WorkSuggestionHost } from "../../src/application/main/work-suggestions/work-suggestion-host.ts";

export const workSuggestionHostStubLayer = (
  overrides: Partial<Context.Service.Shape<typeof WorkSuggestionHost>> = {}
) =>
  Layer.succeed(
    WorkSuggestionHost,
    WorkSuggestionHost.of({
      generate: () =>
        Effect.die(new Error("Unexpected WorkSuggestionHost.generate")),
      progress: () =>
        Effect.die(new Error("Unexpected WorkSuggestionHost.progress")),
      cancel: () =>
        Effect.die(new Error("Unexpected WorkSuggestionHost.cancel")),
      ...overrides,
    })
  );
