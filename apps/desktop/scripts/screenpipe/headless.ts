import { Context, Effect, FileSystem, Layer } from "effect";

import { ScreenpipeClient } from "../../src/main/recorder/screenpipe/client.ts";
import {
  awaitScreenpipeReadiness,
  launchScreenpipe,
} from "../../src/main/recorder/screenpipe/process.ts";
import { buildStamp, screenpipePaths } from "./config.ts";

/**
 * A scoped real recording engine for contract checks. It launches exactly as
 * the recorder does, and capture is never enabled. Returns the engine and the
 * context that holds its client.
 */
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

    const dataDirectory = yield* fs.makeTempDirectoryScoped({
      prefix: "recount-recording-engine-check-",
    });

    const engine = yield* launchScreenpipe({
      executablePath,
      dataDirectory,
      disableVision: options.disableVision,
      ownerPid: process.pid,
      stderr: "inherit",
    });

    const clientContext = yield* Layer.build(
      ScreenpipeClient.layer({ baseUrl: engine.baseUrl, apiKey: engine.apiKey })
    );

    yield* awaitScreenpipeReadiness(
      engine,
      Context.get(clientContext, ScreenpipeClient).checkHistoryReady
    );

    return { engine, clientContext };
  }).pipe(Effect.orDie);
