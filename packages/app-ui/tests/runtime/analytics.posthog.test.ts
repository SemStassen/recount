import { Cause, Effect, ErrorReporter, Layer } from "effect";
import { posthog } from "posthog-js";
import { describe, expect, it, vi } from "vite-plus/test";

import { analyticsPosthogLayer } from "../../src/runtime/analytics.posthog.ts";

describe(analyticsPosthogLayer, () => {
  it("captures a reported failure once and keeps the reporters it was built on", async () => {
    const defect = new Error("Unexpected");
    const existingReporter = vi.fn<() => void>();
    vi.spyOn(posthog, "init").mockReturnValue(posthog);

    const captureException = vi
      .spyOn(posthog, "captureException")
      .mockReturnValue(undefined);

    await Effect.runPromise(
      Effect.gen(function* () {
        yield* ErrorReporter.report(Cause.die(defect));
        yield* ErrorReporter.report(Cause.die(defect));
      }).pipe(
        Effect.provide(
          analyticsPosthogLayer({
            key: "test-key",
            host: "https://eu.i.posthog.com",
          }).pipe(
            Layer.provide(
              ErrorReporter.layer([ErrorReporter.make(existingReporter)])
            )
          )
        )
      )
    );

    expect(captureException).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ message: "Unexpected" }),
      {}
    );
    expect(existingReporter).toHaveBeenCalledOnce();
  });
});
