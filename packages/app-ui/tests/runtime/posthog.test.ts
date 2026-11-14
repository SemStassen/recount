import { Cause, Effect } from "effect";
import { posthog } from "posthog-js";
import { describe, expect, it, vi } from "vite-plus/test";

import { posthogLayer } from "../../src/runtime/posthog.ts";

describe(posthogLayer, () => {
  it("reports the Cause of an Error log and ignores other logs", async () => {
    const defect = new Error("Unexpected");
    vi.spyOn(posthog, "init").mockReturnValue(posthog);

    const captureException = vi
      .spyOn(posthog, "captureException")
      .mockReturnValue(undefined);

    await Effect.runPromise(
      Effect.gen(function* () {
        yield* Effect.logError(Cause.die(defect));
        yield* Effect.logError("No cause");
        yield* Effect.logWarning(Cause.die(new Error("Only a warning")));
      }).pipe(
        Effect.provide(
          posthogLayer({ key: "test-key", host: "https://eu.i.posthog.com" })
        )
      )
    );

    expect(captureException).toHaveBeenCalledExactlyOnceWith(defect);
  });
});
