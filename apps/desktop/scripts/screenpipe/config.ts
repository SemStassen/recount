import { fileURLToPath } from "node:url";

import { Effect, Path } from "effect";

import { sourceIdentity } from "./source-identity.ts";

/** Immutable MIT provenance boundary; builds use desktop-owned local source. */
export const upstreamRevision = "892199f742e46d0c5d9e8c06687b35ca7c2b6547";

export const sourceDirectory = fileURLToPath(
  new URL("../../native/screenpipe/", import.meta.url)
);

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

/** Informational source identity, not a substitute for Cargo freshness checks. */
export const buildStamp = (profile: "release" | "release-dev") =>
  Effect.tryPromise(async () => await sourceIdentity(sourceDirectory)).pipe(
    Effect.map(
      (identity) =>
        `${identity} ${process.platform} ${process.arch} ${profile}\n`
    )
  );
