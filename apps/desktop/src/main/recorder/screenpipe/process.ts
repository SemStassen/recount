import { generateUUID } from "@recount/kernel";
import {
  Config,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Predicate,
  Schedule,
} from "effect";
import type { Path, Scope } from "effect";
import type { HttpClient } from "effect/http";
import { ChildProcess } from "effect/process";
import type { ChildProcessSpawner } from "effect/process";

import { RecordingEngineFailure } from "../recording-engine.ts";
import { ScreenpipeClient } from "./client.ts";
import { findAvailablePort } from "./find-available-port.ts";

const screenpipeLoopbackAddress = "127.0.0.1";

export const screenpipeExecutableName = (
  platform: NodeJS.Platform = process.platform
) => (platform === "win32" ? "screenpipe.exe" : "screenpipe");

/** Where builds stage the recording engine beneath a resources directory. */
export const screenpipeExecutablePath = (
  path: Path.Path,
  resourcesDirectory: string,
  platform: NodeJS.Platform = process.platform
) =>
  path.join(
    resourcesDirectory,
    "screenpipe",
    platform,
    screenpipeExecutableName(platform)
  );

export interface ScreenpipeLaunchOptions {
  readonly executablePath: string;
  readonly dataDirectory: string;
  /** Overrides the inherited PATH, e.g. to find bundled FFmpeg first. */
  readonly searchPath?: string | undefined;
  /** The engine exits when this process dies; scoped finalizers cannot run after recorder death. */
  readonly ownerPid?: number | undefined;
  /** Independent safety guard for contract checks: capture cannot start at all. */
  readonly disableVision?: boolean | undefined;
  readonly stderr?: "ignore" | "inherit" | undefined;
}

/** The only command line Recount runs: local visual OCR, without audio, input, or telemetry. */
export const screenpipeRecordArguments = (
  options: Pick<
    ScreenpipeLaunchOptions,
    "dataDirectory" | "ownerPid" | "disableVision"
  > & { readonly port: number }
): ReadonlyArray<string> => [
  "record",
  "--port",
  String(options.port),
  "--data-dir",
  options.dataDirectory,
  ...(options.disableVision === true ? ["--disable-vision"] : []),
  "--disable-audio",
  "--disable-keyboard-capture",
  "--disable-clipboard-capture",
  ...(options.ownerPid === undefined
    ? []
    : ["--auto-destruct-pid", String(options.ownerPid)]),
];

/** A spawned engine and its authenticated client. Closing the launch scope terminates the child. */
export interface ScreenpipeProcess {
  readonly pid: number;
  readonly baseUrl: URL;
  readonly apiKey: string;
  readonly client: Context.Service.Shape<typeof ScreenpipeClient>;
  readonly isRunning: Effect.Effect<boolean>;
  /** Forcefully ends the engine and joins its exit. */
  readonly kill: Effect.Effect<void>;
  /** Fails when the child exits; it never succeeds. */
  readonly exited: Effect.Effect<never, RecordingEngineFailure>;
}

const readOptionalConfig = (name: string) =>
  Config.option(Config.String(name)).pipe(
    Effect.map(Option.getOrUndefined),
    Effect.mapError(
      (cause) => new RecordingEngineFailure({ reason: "configuration", cause })
    )
  );

/** Spawns the engine on a free loopback port with a fresh API token. Does not wait for readiness. */
export const launchScreenpipe = (
  options: ScreenpipeLaunchOptions
): Effect.Effect<
  ScreenpipeProcess,
  RecordingEngineFailure,
  | Scope.Scope
  | FileSystem.FileSystem
  | HttpClient.HttpClient
  | ChildProcessSpawner.ChildProcessSpawner
> =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const { executablePath } = options;

    const executableExists = yield* fileSystem
      .exists(executablePath)
      .pipe(
        Effect.mapError(
          (cause) =>
            new RecordingEngineFailure({ reason: "configuration", cause })
        )
      );

    if (!executableExists) {
      return yield* new RecordingEngineFailure({
        reason: "missingExecutable",
        cause: `Screenpipe executable is missing at ${executablePath}. Run \`vp run @recount/desktop#native:build:screenpipe\`.`,
      });
    }

    const port = yield* findAvailablePort(screenpipeLoopbackAddress).pipe(
      Effect.mapError(
        (cause) => new RecordingEngineFailure({ reason: "unavailable", cause })
      )
    );

    const baseUrl = new URL(`http://${screenpipeLoopbackAddress}:${port}/`);
    const apiKey = generateUUID();
    const inheritedSearchPath = yield* readOptionalConfig("PATH");
    const systemRoot = yield* readOptionalConfig("SystemRoot");

    const client = Context.get(
      yield* Layer.build(ScreenpipeClient.layer({ baseUrl, apiKey })),
      ScreenpipeClient
    );

    const child = yield* ChildProcess.make(
      executablePath,
      screenpipeRecordArguments({ ...options, port }),
      {
        env: {
          SCREENPIPE_API_KEY: apiKey,
          SCREENPIPE_EXECUTABLE: executablePath,
          SCREENPIPE_DATA_DIR: options.dataDirectory,
          PATH: options.searchPath ?? inheritedSearchPath,
          SystemRoot: systemRoot,
        },
        stderr: options.stderr ?? "ignore",
        stdout: "ignore",
        windowsHide: true,
        // Session closure must finish even if Screenpipe ignores SIGTERM.
        forceKillAfter: "3 seconds",
      }
    ).pipe(
      Effect.mapError(
        (cause) => new RecordingEngineFailure({ reason: "spawnFailed", cause })
      )
    );

    return {
      pid: child.pid,
      baseUrl,
      apiKey,
      client,
      isRunning: child.isRunning.pipe(Effect.orDie),
      kill: Effect.gen(function* () {
        yield* child.kill({ killSignal: "SIGKILL" }).pipe(Effect.orDie);
        // The process adapter reports signal termination as a typed failure;
        // either result still joins the child's exit.
        yield* child.exitCode.pipe(Effect.ignore);
      }),
      exited: child.exitCode.pipe(
        Effect.matchEffect({
          // Signal termination surfaces as a typed failure rather than an exit code.
          onFailure: (cause) =>
            Effect.fail(
              new RecordingEngineFailure({ reason: "processExited", cause })
            ),
          onSuccess: (exitCode) =>
            Effect.fail(
              new RecordingEngineFailure({
                reason: "processExited",
                exitCode,
                cause: "Recording engine exited unexpectedly",
              })
            ),
        })
      ),
    } satisfies ScreenpipeProcess;
  });

/**
 * Polls `check` until it succeeds, failing if the engine exits first or the
 * startup window closes. Each attempt is bounded, so a request the starting
 * engine never answers is retried instead of holding the whole window.
 */
export const awaitScreenpipeReadiness = <E>(
  engine: ScreenpipeProcess,
  check: Effect.Effect<void, E>
) =>
  check.pipe(
    Effect.timeout("1 second"),
    Effect.retry(Schedule.spaced("250 millis")),
    Effect.timeout("30 seconds"),
    Effect.raceFirst(engine.exited),
    Effect.mapError((cause) =>
      cause instanceof RecordingEngineFailure
        ? cause
        : new RecordingEngineFailure({
            reason: Predicate.isTagged(cause, "TimeoutError")
              ? "readinessTimeout"
              : "unavailable",
            cause,
          })
    )
  );
