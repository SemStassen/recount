import { Cause, Effect, ErrorReporter } from "effect";

export const serverErrorReporterLayer = ErrorReporter.layer([
  ErrorReporter.make(({ cause, error, attributes, fiber }) => {
    // Domain refusals are expected outcomes; only report defects so they do not log as server errors.
    if (!Cause.hasDies(cause)) {
      return;
    }

    Effect.runSyncWith(fiber.context)(
      Effect.logError("Backend failure", { error, ...attributes })
    );
  }),
]);
