import { NodePath } from "@effect/platform-node";
import { Effect, Path } from "effect";

const path = Effect.runSync(Path.Path.pipe(Effect.provide(NodePath.layer)));

/** Final MIT-licensed upstream core and its immutable Recount snapshot. */
export const upstreamRevision = "892199f742e46d0c5d9e8c06687b35ca7c2b6547";

export const snapshotRevision = "96ef0e24147fc8895281f0ae3c549b480dbf605e";

export const executableName =
  process.platform === "win32" ? "screenpipe.exe" : "screenpipe";

export const executablePath = path.resolve(
  import.meta.dirname,
  "../../resources/screenpipe",
  process.platform,
  executableName
);

export const specPath = path.resolve(
  import.meta.dirname,
  "../../src/tracker/screenpipe/generated/openapi.json"
);

export const buildStampPath = `${executablePath}.revision`;

export const buildStamp = `${snapshotRevision} ${process.platform} ${process.arch}\n`;
