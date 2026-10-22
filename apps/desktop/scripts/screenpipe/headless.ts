import { Effect, FileSystem } from "effect";

import {
  awaitScreenpipeReadiness,
  launchScreenpipe,
} from "../../src/main/recorder/screenpipe/process.ts";
import { buildStamp, screenpipePaths } from "./config.ts";

/** Scoped real recording engine for contract checks, launched exactly as the recorder does; capture is never enabled. */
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

    yield* awaitScreenpipeReadiness(engine, engine.client.checkHistoryReady);

    return engine;
  }).pipe(Effect.orDie);
