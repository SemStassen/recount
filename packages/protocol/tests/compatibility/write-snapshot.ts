import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Effect, FileSystem, Path } from "effect";

import { makeSurface } from "./surface.ts";

/** Records the `v1` surface that the oldest served desktop build expects. Run it when the minimum desktop version changes. */
const writeSnapshot = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const file = yield* path.fromFileUrl(
    new URL("v1-surface.json", import.meta.url)
  );

  yield* fileSystem.writeFileString(
    file,
    `${JSON.stringify(makeSurface(), null, 2)}\n`
  );
});

BunRuntime.runMain(writeSnapshot.pipe(Effect.provide(BunServices.layer)));
