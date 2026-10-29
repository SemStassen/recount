import { Effect, ErrorReporter } from "effect";

export const apiErrorReporterLayer = ErrorReporter.layer([
  ErrorReporter.make(({ error, attributes, fiber }) => {
    Effect.runSyncWith(fiber.context)(
      Effect.logError("Backend failure", { error, ...attributes })
    );
  }),
]);
