import { generateUUID } from "@recount/kernel";
import {
  Config,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Schedule,
} from "effect";
import { ChildProcess } from "effect/process";

import { ScreenpipeClient } from "./client.ts";
import { ScreenpipeError } from "./errors.ts";
import { findAvailablePort } from "./find-available-port.ts";

const screenpipeLoopbackAddress = "127.0.0.1";

/** Arguments which keep Screenpipe limited to local visual OCR. */
const screenpipeArguments = (
  port: number,
  dataDirectory: string
): ReadonlyArray<string> => [
  "record",
  "--port",
  String(port),
  "--data-dir",
  dataDirectory,
  "--disable-audio",
  "--disable-telemetry",
  "--disable-keyboard-capture",
  "--disable-clipboard-capture",
  "--auto-destruct-pid",
  String(process.pid),
];

interface ScreenpipeOptions {
  readonly executablePath: string;
  readonly dataDirectory: string;
}

export interface ScreenpipeSession {
  readonly getRecordedActivityEvidence: Context.Service.Shape<
    typeof ScreenpipeClient
  >["getRecordedActivityEvidence"];
  readonly getRecordedActivitySummary: Context.Service.Shape<
    typeof ScreenpipeClient
  >["getRecordedActivitySummary"];
  readonly waitForExit: Effect.Effect<void, ScreenpipeError>;
}

/** Acquires one ready sidecar. Closing the caller's scope terminates the child. */
export const acquireScreenpipeSession = (options: ScreenpipeOptions) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const { executablePath } = options;
    const executableExists = yield* fileSystem.exists(executablePath);

    if (!executableExists) {
      return yield* new ScreenpipeError({
        cause: `Screenpipe executable is missing at ${executablePath}. Run \`vp run @recount/desktop#build-screenpipe\`.`,
      });
    }

    const port = yield* findAvailablePort(screenpipeLoopbackAddress);

    const apiKey = generateUUID();

    const searchPath = Option.getOrUndefined(
      yield* Config.option(Config.String("PATH"))
    );

    const systemRoot = Option.getOrUndefined(
      yield* Config.option(Config.String("SystemRoot"))
    );

    // The endpoint and token belong to this capture session, as does the client layer.
    const clientContext = yield* Layer.build(
      ScreenpipeClient.layer({
        baseUrl: new URL(`http://${screenpipeLoopbackAddress}:${port}/`),
        apiKey,
      })
    );

    const client = Context.get(clientContext, ScreenpipeClient);

    const child = yield* ChildProcess.make(
      executablePath,
      screenpipeArguments(port, options.dataDirectory),
      {
        env: {
          SCREENPIPE_API_KEY: apiKey,
          SCREENPIPE_EXECUTABLE: executablePath,
          SCREENPIPE_DATA_DIR: options.dataDirectory,
          PATH: searchPath,
          SystemRoot: systemRoot,
        },
        stderr: "ignore",
        stdout: "ignore",
        windowsHide: true,
        // Session closure must finish even if Screenpipe ignores SIGTERM.
        forceKillAfter: "3 seconds",
      }
    );

    // Wait for readiness, failing if the child exits or startup takes too long.
    yield* client.checkCaptureReady.pipe(
      Effect.retry(Schedule.spaced("250 millis")),
      Effect.raceFirst(
        child.exitCode.pipe(
          Effect.flatMap((code) =>
            Effect.fail(
              new ScreenpipeError({
                cause: new Error(`Screenpipe exited during startup (${code}).`),
              })
            )
          )
        )
      ),
      Effect.timeout("30 seconds")
    );

    return {
      getRecordedActivityEvidence: client.getRecordedActivityEvidence,
      getRecordedActivitySummary: client.getRecordedActivitySummary,
      waitForExit: child.exitCode.pipe(
        Effect.asVoid,
        Effect.mapError((cause) => new ScreenpipeError({ cause }))
      ),
    } satisfies ScreenpipeSession;
  });
