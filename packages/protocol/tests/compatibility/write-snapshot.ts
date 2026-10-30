import * as BunServices from "@effect/platform-bun/BunServices";
import { Effect, FileSystem, Path } from "effect";

import { makeSurface } from "./surface.ts";

/** Records the `v1` surface of the current protocol revision. Run it when the revision changes. */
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

await Effect.runPromise(writeSnapshot.pipe(Effect.provide(BunServices.layer)));
