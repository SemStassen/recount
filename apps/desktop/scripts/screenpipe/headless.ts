import * as NodeSocketServer from "@effect/platform-node/NodeSocketServer";
import { generateUUID } from "@recount/kernel";
import {
  Context,
  Effect,
  FileSystem,
  Layer,
  Predicate,
  Schedule,
} from "effect";
import { ChildProcess } from "effect/process";

import { ScreenpipeClient } from "../../src/recorder/screenpipe/client.ts";
import { buildStamp, screenpipePaths } from "./config.ts";

/** Scoped real recording engine for contract checks; capture is never enabled. */
export const acquireHeadlessScreenpipe = (options: {
  readonly disableVision: boolean;
}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const { executablePath, buildStampPath } = yield* screenpipePaths;

    if (
      (yield* fs.readFileString(buildStampPath)) !==
      (yield* buildStamp("release"))
    ) {
      return yield* Effect.die(
        new Error("Build the local release recording engine first.")
      );
    }

    const directory = yield* fs.makeTempDirectoryScoped({
      prefix: "recount-recording-engine-check-",
    });

    const port = yield* Effect.scoped(
      Effect.gen(function* () {
        const server = yield* NodeSocketServer.make({
          host: "127.0.0.1",
          port: 0,
        });

        if (Predicate.isTagged("UnixPathAddress")(server.address)) {
          return yield* Effect.die(new Error("Expected a loopback TCP port."));
        }

        return server.address.port;
      })
    );

    const apiKey = generateUUID();
    const baseUrl = new URL(`http://127.0.0.1:${port}/`);

    const child = yield* ChildProcess.make(
      executablePath,
      [
        "record",
        "--port",
        String(port),
        "--data-dir",
        directory,
        ...(options.disableVision ? ["--disable-vision"] : []),
        "--disable-audio",
        "--disable-telemetry",
        "--disable-keyboard-capture",
        "--disable-clipboard-capture",
        "--disable-meeting-detector",
        "--disable-snapshot-compaction",
      ],
      {
        env: { SCREENPIPE_API_KEY: apiKey, SCREENPIPE_DATA_DIR: directory },
        stdout: "ignore",
        stderr: "inherit",
        forceKillAfter: "3 seconds",
      }
    );

    const context = yield* Layer.build(
      ScreenpipeClient.layer({ baseUrl, apiKey })
    );

    const client = Context.get(context, ScreenpipeClient);
    yield* client.checkHistoryReady.pipe(
      Effect.retry(Schedule.spaced("250 millis")),
      Effect.timeout("30 seconds"),
      Effect.raceFirst(
        child.exitCode.pipe(
          Effect.flatMap((code) =>
            Effect.die(
              new Error(
                `Headless recording engine exited during startup (${code}).`
              )
            )
          )
        )
      )
    );

    return { client, baseUrl, apiKey };
  });
