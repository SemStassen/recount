import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Effect, FileSystem, Path } from "effect";
import { ChildProcess } from "effect/process";

import {
  buildStamp,
  executableName,
  screenpipePaths,
  snapshotRevision,
  upstreamRevision,
} from "./config.ts";

const repository = "https://github.com/SemStassen/recount-screenpipe.git";

const run = (command: string, args: ReadonlyArray<string>, cwd: string) =>
  Effect.scoped(
    Effect.gen(function* () {
      const process = yield* ChildProcess.make(command, args, {
        cwd,
        stdout: "inherit",
        stderr: "inherit",
      });

      const exitCode = yield* process.exitCode;

      if (exitCode !== 0) {
        return yield* Effect.fail(
          new Error(
            `${command} ${args.join(" ")} exited with status ${exitCode}.`
          )
        );
      }

      return yield* Effect.void;
    })
  );

const checkoutSnapshot = (sourceDirectory: string) =>
  Effect.forEach(
    [
      ["init"],
      ["config", "filter.lfs.process", ""],
      ["config", "filter.lfs.required", "false"],
      ["config", "filter.lfs.clean", "cat"],
      ["config", "filter.lfs.smudge", "cat"],
      ["remote", "add", "origin", repository],
      ["fetch", "--depth=1", "origin", snapshotRevision],
      ["checkout", "--detach", "FETCH_HEAD"],
    ],
    (args) => run("git", args, sourceDirectory),
    { concurrency: 1, discard: true }
  );

const verifyProvenance = (sourceDirectory: string, path: Path.Path) =>
  Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;

    const provenance = yield* fileSystem.readFileString(
      path.join(sourceDirectory, "UPSTREAM.md")
    );

    if (!provenance.includes(upstreamRevision)) {
      return yield* Effect.fail(
        new Error(
          `Screenpipe snapshot does not attest to upstream ${upstreamRevision}.`
        )
      );
    }

    return yield* Effect.void;
  });

/** Ensures Recount has the executable built from the approved Screenpipe snapshot. */
const build = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { executablePath, buildStampPath } = yield* screenpipePaths;

  if (
    (yield* fileSystem.exists(executablePath)) &&
    (yield* fileSystem.exists(buildStampPath))
  ) {
    const previous = yield* fileSystem.readFileString(buildStampPath);

    if (previous === buildStamp) {
      yield* Effect.log(`Using pinned Screenpipe binary at ${executablePath}.`);

      return;
    }
  }

  const sourceDirectory = yield* fileSystem.makeTempDirectoryScoped({
    prefix: "recount-screenpipe-",
  });

  yield* checkoutSnapshot(sourceDirectory);
  yield* verifyProvenance(sourceDirectory, path);
  yield* run(
    "cargo",
    [
      "build",
      "--jobs",
      "1",
      "--locked",
      "--release",
      "--manifest-path",
      "crates/screenpipe-engine/Cargo.toml",
      "--bin",
      "screenpipe",
    ],
    sourceDirectory
  );
  yield* fileSystem.makeDirectory(path.dirname(executablePath), {
    recursive: true,
  });
  // Remove the stamp first so an interrupted copy cannot become a cache hit.
  yield* fileSystem.remove(buildStampPath, { force: true });
  yield* fileSystem.copyFile(
    path.join(sourceDirectory, "target/release", executableName),
    executablePath
  );
  yield* fileSystem.writeFileString(buildStampPath, buildStamp);
  yield* Effect.log(
    `Built Screenpipe ${upstreamRevision} from snapshot ${snapshotRevision} at ${executablePath}.`
  );
});

NodeRuntime.runMain(
  Effect.scoped(build).pipe(Effect.provide(NodeServices.layer))
);
