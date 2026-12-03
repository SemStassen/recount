import { Deferred, Effect, FileSystem, Layer, Path, Schema } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

export const FakeScreenpipeMode = Schema.Literals([
  /** Serves history and capture like a working engine. */
  "healthy",
  /** Ignores SIGTERM, so only a forced kill ends it. */
  "stubborn",
  /** Answers every request with HTTP 503 and never becomes ready. */
  "unhealthy",
  /** Never answers its first request. */
  "drop-first-request",
  /** Refuses to stop capture. */
  "stop-rejected",
  /** Exits right after it starts, as a bad binary or a taken port would. */
  "exits",
]);

export type FakeScreenpipeMode = typeof FakeScreenpipeMode.Type;

/** One line of the fake's log: a start, a request that crossed the boundary, or its owner's exit. */
export const FakeScreenpipeLogEntry = Schema.Union([
  Schema.Struct({ event: Schema.Literal("started"), pid: Schema.Finite }),
  Schema.Struct({ event: Schema.Literal("owner exited") }),
  Schema.Struct({
    event: Schema.Literal("request"),
    method: Schema.String,
    url: Schema.String,
    body: Schema.optional(
      Schema.Struct({
        enabled: Schema.Boolean,
        request_permissions: Schema.Boolean,
      })
    ),
  }),
]);

export type FakeScreenpipeLogEntry = typeof FakeScreenpipeLogEntry.Type;

const fakeScreenpipeScript = new URL(
  "fake-screenpipe-process.ts",
  import.meta.url
);

/**
 * Runs the fake in place of whatever executable Recount launches, keeping its
 * arguments and environment and adding the fake's mode and log.
 */
export const fakeScreenpipeSpawner = (options: {
  readonly mode: FakeScreenpipeMode;
  readonly logPath: string;
  readonly spawned?: Deferred.Deferred<ChildProcessSpawner.ChildProcessHandle>;
}) =>
  Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function* () {
      const childProcessSpawner =
        yield* ChildProcessSpawner.ChildProcessSpawner;

      const path = yield* Path.Path;
      const script = yield* path.fromFileUrl(fakeScreenpipeScript);

      return ChildProcessSpawner.make((command) => {
        if (!ChildProcess.isStandardCommand(command)) {
          return Effect.die(
            new Error("Screenpipe is launched as a single command.")
          );
        }

        return childProcessSpawner
          .spawn(
            ChildProcess.make("bun", [script, ...command.args], {
              ...command.options,
              // Unset entries fall back to the runner's environment, so
              // Bun is found even when Recount passes no PATH of its own.
              env: {
                ...Object.fromEntries(
                  Object.entries(command.options.env ?? {}).filter(
                    ([, value]) => value !== undefined
                  )
                ),
                FAKE_SCREENPIPE_MODE: options.mode,
                FAKE_SCREENPIPE_LOG: options.logPath,
              },
              extendEnv: true,
            })
          )
          .pipe(
            Effect.tap((handle) =>
              options.spawned
                ? Deferred.succeed(options.spawned, handle)
                : Effect.void
            )
          );
      });
    })
  );

/**
 * A fake Screenpipe for one test: its spawner layer, a data directory and the
 * executable path to configure, and what it logged. The directory and its log
 * are removed with the test scope, after the processes it started.
 * `isCaptureEnabled` stores that preference in the directory, as a user who
 * enabled capture before quitting would have.
 */
export const makeFakeScreenpipe = Effect.fnUntraced(function* ({
  mode = "healthy",
  isCaptureEnabled = false,
}: {
  readonly mode?: FakeScreenpipeMode;
  readonly isCaptureEnabled?: boolean;
} = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const directory = yield* fileSystem.makeTempDirectoryScoped({
    prefix: "recount-fake-screenpipe-",
  });

  if (isCaptureEnabled) {
    yield* fileSystem.writeFileString(
      path.join(directory, "recorder-preferences.json"),
      JSON.stringify({ version: 1, value: { isCaptureEnabled } })
    );
  }

  const logPath = path.join(directory, "fake-screenpipe.log");
  yield* fileSystem.writeFileString(logPath, "");

  const spawned =
    yield* Deferred.make<ChildProcessSpawner.ChildProcessHandle>();

  const log = fileSystem.readFileString(logPath).pipe(
    Effect.orDie,
    Effect.map((contents) =>
      Schema.decodeSync(
        Schema.Array(Schema.fromJsonString(FakeScreenpipeLogEntry))
      )(contents.split("\n").filter((line) => line !== ""))
    )
  );

  return {
    directory,
    logPath,
    /** Exists, so Recount's executable check passes; the spawner runs the fake instead. */
    executablePath: yield* path.fromFileUrl(fakeScreenpipeScript),
    dataDirectory: path.join(directory, "screenpipe"),
    spawner: fakeScreenpipeSpawner({ mode, logPath, spawned }),
    /** The first fake Recount started, once it has. */
    child: Deferred.await(spawned),
    /** The PIDs of every fake started so far. */
    pids: log.pipe(
      Effect.map((entries) =>
        entries.flatMap((entry) =>
          entry.event === "started" ? [entry.pid] : []
        )
      )
    ),
    /** Whether a fake saw the PID Recount passed exit, and is exiting itself. */
    sawOwnerExit: log.pipe(
      Effect.map((entries) =>
        entries.some((entry) => entry.event === "owner exited")
      )
    ),
    /** Capture requests Recount sent, in order. */
    captureRequests: log.pipe(
      Effect.map((entries) =>
        entries.flatMap((entry) => {
          if (entry.event === "request" && entry.body !== undefined) {
            return [entry.body];
          }

          return [];
        })
      )
    ),
  };
});
