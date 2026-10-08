import type { Context } from "effect";
import { Effect, Layer } from "effect";

import { WorkSuggestionHost } from "../../src/application/main/work-suggestions/host.ts";

export const workSuggestionHostTestLayer = (
  overrides: Partial<Context.Service.Shape<typeof WorkSuggestionHost>> = {}
) =>
  Layer.succeed(
    WorkSuggestionHost,
    WorkSuggestionHost.of({
      generate: () => Effect.die("Unexpected WorkSuggestionHost.generate"),
      progress: () => Effect.die("Unexpected WorkSuggestionHost.progress"),
      cancel: () => Effect.die("Unexpected WorkSuggestionHost.cancel"),
      ...overrides,
    })
  );
