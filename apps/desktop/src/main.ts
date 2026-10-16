import * as NodeServices from "@effect/platform-node/NodeServices";
import { Cause, ConfigProvider, Effect, Exit, Layer } from "effect";
import { app } from "electron";

import { startApplication } from "./application/start.ts";
import { loadRecorder } from "./load-recorder.ts";
import { prepareDesktop } from "./shared/bootstrap.ts";
import { recorderArgument } from "./shared/process-arguments.ts";

const program = Effect.gen(function* () {
  const wasOpenedAtLogin =
    process.platform === "darwin" &&
    app.getLoginItemSettings().wasOpenedAtLogin;

  const isRecorderProcess =
    process.argv.includes(recorderArgument) || wasOpenedAtLogin;

  const shouldStartProcess = yield* prepareDesktop(
    isRecorderProcess ? "recorder" : "application"
  );

  if (!shouldStartProcess) {
    return;
  }

  yield* isRecorderProcess ? loadRecorder() : startApplication();
}).pipe(
  // Keep explicit empty values distinct from missing configuration for validation.
  Effect.provide(
    Layer.merge(
      NodeServices.layer,
      ConfigProvider.layer(
        ConfigProvider.fromEnv({ preserveEmptyStrings: true })
      )
    )
  ),
  Effect.onExit((exit) =>
    Effect.gen(function* () {
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
        yield* Effect.logError("[desktop] runtime failed.", exit.cause);
        app.exit(1);

        return;
      }

      app.exit(0);
    })
  )
);

// Start bootstrap synchronously, then let Electron's event loop drive the root
// fiber. Awaiting the process lifetime here could block the readiness it awaits.
Effect.runFork(program);
