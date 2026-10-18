import { generateUUID } from "@recount/kernel";
import {
  Config,
  ConfigProvider,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Predicate,
  Schedule,
} from "effect";
import { HttpClient } from "effect/http";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import {
  CollectorSessionSource,
  CollectorSessionError,
  CollectorStartError,
} from "../collector-session.ts";
import type {
  CaptureAccessMode,
  CollectorSession,
} from "../collector-session.ts";
import { ScreenpipeClient } from "./client.ts";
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
  // Scoped finalizers cannot run after recorder process death.
  "--auto-destruct-pid",
  String(process.pid),
];

interface ScreenpipeOptions {
  readonly executablePath: string;
  readonly dataDirectory: string;
  readonly searchPath?: string | undefined;
}

/** Acquires one ready sidecar. Closing the caller's scope terminates the child. */
export const acquireScreenpipeSession = (options: ScreenpipeOptions) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const { executablePath } = options;

    const executableExists = yield* fileSystem
      .exists(executablePath)
      .pipe(
        Effect.mapError(
          (cause) => new CollectorStartError({ reason: "configuration", cause })
        )
      );

    if (!executableExists) {
      return yield* new CollectorStartError({
        reason: "missingExecutable",
        cause: `Screenpipe executable is missing at ${executablePath}. Run \`vp run @recount/desktop#build-screenpipe\`.`,
      });
    }

    const port = yield* findAvailablePort(screenpipeLoopbackAddress).pipe(
      Effect.mapError(
        (cause) => new CollectorStartError({ reason: "unavailable", cause })
      )
    );

    const apiKey = generateUUID();

    const searchPath = Option.getOrUndefined(
      yield* Config.option(Config.String("PATH")).pipe(
        Effect.mapError(
          (cause) => new CollectorStartError({ reason: "configuration", cause })
        )
      )
    );

    const systemRoot = Option.getOrUndefined(
      yield* Config.option(Config.String("SystemRoot")).pipe(
        Effect.mapError(
          (cause) => new CollectorStartError({ reason: "configuration", cause })
        )
      )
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
          PATH: options.searchPath ?? searchPath,
          SystemRoot: systemRoot,
        },
        stderr: "ignore",
        stdout: "ignore",
        windowsHide: true,
        // Session closure must finish even if Screenpipe ignores SIGTERM.
        forceKillAfter: "3 seconds",
      }
    ).pipe(
      Effect.mapError(
        (cause) => new CollectorStartError({ reason: "spawnFailed", cause })
      )
    );

    // Wait for readiness, failing if the child exits or startup takes too long.
    yield* client.checkCaptureReady.pipe(
      Effect.retry(Schedule.spaced("250 millis")),
      Effect.raceFirst(
        child.exitCode.pipe(
          Effect.flatMap((code) =>
            Effect.fail(
              new CollectorStartError({
                reason: "processExited",
                cause: new Error(`Screenpipe exited during startup (${code}).`),
              })
            )
          )
        )
      ),
      Effect.timeout("30 seconds"),
      Effect.mapError((cause) =>
        cause instanceof CollectorStartError
          ? cause
          : new CollectorStartError({
              reason: Predicate.isTagged(cause, "TimeoutError")
                ? "readinessTimeout"
                : "processExited",
              cause,
            })
      )
    );

    return {
      getRecordedActivityEvidence: (query) =>
        client
          .getRecordedActivityEvidence(query)
          .pipe(
            Effect.catchTag("desktop/ScreenpipeError", (cause) =>
              Effect.fail(new CollectorSessionError({ cause }))
            )
          ),
      getRecordedActivitySummary: (query) =>
        client
          .getRecordedActivitySummary(query)
          .pipe(
            Effect.mapError((cause) => new CollectorSessionError({ cause }))
          ),
      waitForExit: child.exitCode.pipe(
        Effect.mapError((cause) => new CollectorSessionError({ cause }))
      ),
    } satisfies CollectorSession;
  });

/** Capture native dependencies once; each open still owns its token, client and child scope. */
export const collectorSessionSourceScreenpipeLayer = (
  options: ScreenpipeOptions,
  requireAccess: (
    access: CaptureAccessMode
  ) => Effect.Effect<void, CollectorStartError>
) =>
  Layer.effect(
    CollectorSessionSource,
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const httpClient = yield* HttpClient.HttpClient;
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const config = yield* ConfigProvider.ConfigProvider;

      return CollectorSessionSource.of({
        open: (access) =>
          requireAccess(access).pipe(
            Effect.andThen(acquireScreenpipeSession(options)),
            Effect.provideService(FileSystem.FileSystem, fileSystem),
            Effect.provideService(HttpClient.HttpClient, httpClient),
            Effect.provideService(
              ChildProcessSpawner.ChildProcessSpawner,
              spawner
            ),
            Effect.provideService(ConfigProvider.ConfigProvider, config)
          ),
      });
    })
  );
