import { randomUUID } from "node:crypto";

import { Context, Effect, FileSystem, Layer, Schedule } from "effect";
import { ChildProcess } from "effect/unstable/process";

import { findAvailablePort } from "../../utils/find-available-port.ts";
import { ScreenpipeClient } from "./client.ts";
import { ScreenpipeError } from "./errors.ts";

export const SCREENPIPE_REVISION = "892199f742e46d0c5d9e8c06687b35ca7c2b6547";
export const SCREENPIPE_LOOPBACK_ADDRESS = "127.0.0.1";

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
];

interface ScreenpipeOptions {
  readonly executablePath: string;
  readonly dataDirectory: string;
}

/** The local Screenpipe sidecar and its activity query interface. */
export class ScreenpipeSession extends Context.Service<
  ScreenpipeSession,
  {
    readonly getActivitySummary: Context.Service.Shape<
      typeof ScreenpipeClient
    >["getActivitySummary"];
    readonly waitForExit: Effect.Effect<void, ScreenpipeError>;
  }
>()("@recount/desktop/ScreenpipeSession") {
  static readonly layer = (options: ScreenpipeOptions) =>
    Layer.effect(
      ScreenpipeSession,
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const { executablePath } = options;
        const executableExists = yield* fileSystem.exists(executablePath);

        if (!executableExists) {
          return yield* new ScreenpipeError({
            cause: `Screenpipe executable is missing at ${executablePath}. Run \`vp run @recount/desktop#build-screenpipe\`.`,
          });
        }

        const port = yield* findAvailablePort(SCREENPIPE_LOOPBACK_ADDRESS);

        const apiKey = randomUUID();
        const childEnvironment: Record<string, string> = {
          SCREENPIPE_API_KEY: apiKey,
        };
        if (process.env.PATH !== undefined) {
          childEnvironment.PATH = process.env.PATH;
        }
        if (process.env.SystemRoot !== undefined) {
          childEnvironment.SystemRoot = process.env.SystemRoot;
        }
        // The endpoint and token belong to this capture session, as does the client layer.
        const clientContext = yield* Layer.build(
          ScreenpipeClient.layer({
            baseUrl: new URL(`http://${SCREENPIPE_LOOPBACK_ADDRESS}:${port}/`),
            apiKey,
          })
        );
        const client = Context.get(clientContext, ScreenpipeClient);

        const child = yield* ChildProcess.make(
          executablePath,
          screenpipeArguments(port, options.dataDirectory),
          {
            env: childEnvironment,
            stderr: "ignore",
            stdout: "ignore",
            windowsHide: true,
            // Session closure must finish even if Screenpipe ignores SIGTERM.
            forceKillAfter: "3 seconds",
          }
        );

        // Wait for readiness, failing if the child exits or startup takes too long.
        yield* client.getHealth().pipe(
          Effect.retry(Schedule.spaced("250 millis")),
          Effect.raceFirst(
            child.exitCode.pipe(
              Effect.flatMap((code) =>
                Effect.fail(
                  new ScreenpipeError({
                    cause: new Error(
                      `Screenpipe exited during startup (${code}).`
                    ),
                  })
                )
              )
            )
          ),
          Effect.timeout("10 seconds")
        );

        return ScreenpipeSession.of({
          getActivitySummary: client.getActivitySummary,
          waitForExit: child.exitCode.pipe(
            Effect.asVoid,
            Effect.mapError((cause) => new ScreenpipeError({ cause }))
          ),
        });
      })
    );
}
