import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path } from "effect";

import { runCargo } from "./cargo.ts";
import {
  buildStamp,
  screenpipePaths,
  sourceDirectory,
  upstreamRevision,
} from "./config.ts";

const verifyProvenance = (path: Path.Path) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;

    const provenance = yield* fileSystem.readFileString(
      path.join(sourceDirectory, "UPSTREAM.md")
    );

    if (!provenance.includes(upstreamRevision)) {
      return yield* Effect.die(
        new Error(
          `Screenpipe source does not attest to upstream ${upstreamRevision}.`
        )
      );
    }

    if (yield* fileSystem.exists(path.join(sourceDirectory, "ee"))) {
      return yield* Effect.die(
        new Error("The Screenpipe enterprise directory must remain excluded.")
      );
    }

    return yield* Effect.void;
  });

/** Build the local fork; Cargo owns freshness and retains its target cache. */
const build = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { executablePath, buildStampPath } = yield* screenpipePaths;

  yield* verifyProvenance(path);

  const profile = process.argv[2] ?? "release";

  if (
    process.argv.length > 3 ||
    (profile !== "release" && profile !== "release-dev")
  ) {
    return yield* Effect.die(
      new Error("Usage: build.ts [release|release-dev]")
    );
  }

  const sourceStamp = yield* buildStamp(profile);

  // Always consult Cargo: source, toolchain, flags, and dependency freshness
  // cannot be represented safely by the former fixed snapshot cache key.
  yield* runCargo([
    "build",
    "--jobs",
    "1",
    "--locked",
    "--target-dir",
    path.join(sourceDirectory, "target"),
    "--profile",
    profile,
    "--manifest-path",
    "crates/screenpipe-engine/Cargo.toml",
    "--bin",
    "screenpipe",
  ]);

  if ((yield* buildStamp(profile)) !== sourceStamp) {
    return yield* Effect.die(
      new Error(
        "Screenpipe source changed during compilation. Run the build again."
      )
    );
  }

  yield* fileSystem.makeDirectory(path.dirname(executablePath), {
    recursive: true,
  });

  const stagingDirectory = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.dirname(executablePath),
    prefix: ".stage-",
  });

  const executableName = path.basename(executablePath);
  const stagedExecutablePath = path.join(stagingDirectory, executableName);

  yield* fileSystem.copyFile(
    path.join(sourceDirectory, "target", profile, executableName),
    stagedExecutablePath
  );
  const runtimeDlls: Array<string> = [];
  let windowsRuntimeDirectory: string | undefined;

  if (process.platform === "win32") {
    if (process.arch !== "x64" && process.arch !== "arm64") {
      return yield* Effect.die(
        new Error(
          `Unsupported Windows recording engine architecture: ${process.arch}`
        )
      );
    }

    windowsRuntimeDirectory = path.join(
      sourceDirectory,
      "target/native-deps",
      `onnxruntime-win-${process.arch === "arm64" ? "arm64" : "x64"}-1.22.0`
    );
    const libraryDirectory = path.join(windowsRuntimeDirectory, "lib");
    const entries = yield* fileSystem.readDirectory(libraryDirectory);

    if (!entries.includes("onnxruntime.dll")) {
      return yield* Effect.die(
        new Error(`Missing Windows ONNX Runtime in ${libraryDirectory}`)
      );
    }

    for (const filename of entries.filter((entry) => entry.endsWith(".dll"))) {
      yield* fileSystem.copyFile(
        path.join(libraryDirectory, filename),
        path.join(stagingDirectory, filename)
      );
      runtimeDlls.push(filename);
    }
  }

  // Replace the pathname atomically so a running recording engine keeps its old inode.
  yield* fileSystem.remove(buildStampPath, { force: true });
  yield* fileSystem.rename(stagedExecutablePath, executablePath);

  for (const filename of runtimeDlls) {
    yield* fileSystem.rename(
      path.join(stagingDirectory, filename),
      path.join(path.dirname(executablePath), filename)
    );
  }

  const licensesDirectory = path.join(
    path.dirname(path.dirname(executablePath)),
    "licenses"
  );

  yield* fileSystem.makeDirectory(licensesDirectory, { recursive: true });

  for (const filename of ["LICENSE.md", "UPSTREAM.md"]) {
    yield* fileSystem.copyFile(
      path.join(sourceDirectory, filename),
      path.join(licensesDirectory, filename)
    );
  }

  if (windowsRuntimeDirectory !== undefined) {
    const runtimeNoticesDirectory = path.join(licensesDirectory, "onnxruntime");

    yield* fileSystem.makeDirectory(runtimeNoticesDirectory, {
      recursive: true,
    });

    for (const filename of ["LICENSE", "ThirdPartyNotices.txt"]) {
      yield* fileSystem.copyFile(
        path.join(windowsRuntimeDirectory, filename),
        path.join(runtimeNoticesDirectory, filename)
      );
    }
  }

  yield* fileSystem.writeFileString(buildStampPath, sourceStamp);
  yield* Effect.log(
    `Built local Screenpipe fork (${sourceStamp.trim()}) at ${executablePath}.`
  );

  return yield* Effect.void;
});

NodeRuntime.runMain(
  Effect.scoped(build).pipe(Effect.provide(NodeServices.layer))
);
