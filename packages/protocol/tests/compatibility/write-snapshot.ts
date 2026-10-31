import * as BunServices from "@effect/platform-bun/BunServices";
import { Effect, FileSystem, Option, Path, Schema } from "effect";

import { releasedProtocolRevision } from "#rpc/v1/index.ts";

import { incompatibilities } from "./compatibility.ts";
import { makeSurface, Surface } from "./surface.ts";

/**
 * Records the `v1` surface of the current protocol revision. Run it when the revision changes. It
 * refuses a breaking change to a released revision, because released builds depend on it.
 */
const writeSnapshot = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const file = yield* path.fromFileUrl(
    new URL("v1-surface.json", import.meta.url)
  );

  const recorded = yield* fileSystem
    .readFileString(file)
    .pipe(Effect.flatMap(Schema.decodeEffect(Schema.fromJsonString(Surface))));

  const surface = makeSurface();

  const breaks =
    recorded.protocolRevision === surface.protocolRevision &&
    Option.exists(
      releasedProtocolRevision,
      (released) => surface.protocolRevision <= released
    )
      ? incompatibilities(recorded, surface)
      : [];

  if (breaks.length > 0) {
    return yield* Effect.die(
      new Error(
        `Revision ${surface.protocolRevision} is released. Set a new protocolRevision before you record a breaking change:\n${breaks.join("\n")}`
      )
    );
  }

  return yield* fileSystem.writeFileString(
    file,
    `${JSON.stringify(surface, null, 2)}\n`
  );
});

await Effect.runPromise(writeSnapshot.pipe(Effect.provide(BunServices.layer)));
