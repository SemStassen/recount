import { Effect, Path } from "effect";

/** Final MIT-licensed upstream core and its immutable Recount snapshot. */
export const upstreamRevision = "892199f742e46d0c5d9e8c06687b35ca7c2b6547";

export const snapshotRevision = "96ef0e24147fc8895281f0ae3c549b480dbf605e";

export const executableName =
  process.platform === "win32" ? "screenpipe.exe" : "screenpipe";

export const screenpipePaths = Effect.gen(function* () {
  const path = yield* Path.Path;

  const executablePath = path.resolve(
    import.meta.dirname,
    "../../resources/screenpipe",
    process.platform,
    executableName
  );

  const specPath = path.resolve(
    import.meta.dirname,
    "../../src/recorder/screenpipe/generated/openapi.json"
  );

  return {
    executablePath,
    specPath,
    buildStampPath: `${executablePath}.revision`,
  };
});

export const buildStamp = `${snapshotRevision} ${process.platform} ${process.arch}\n`;
