import { NodeRuntime, NodeServices } from "@effect/platform-node";
import { Effect, FileSystem, Path } from "effect";
import { ChildProcess } from "effect/process";

const program = Effect.gen(function* () {
  if (process.platform !== "darwin") {
    return yield* Effect.fail(
      new Error(
        "The Apple work classifier requires macOS and the macOS 26 SDK."
      )
    );
  }

  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;

  const directory = path.resolve(
    import.meta.dirname,
    "../resources/work-classifier"
  );

  yield* fileSystem.makeDirectory(directory, { recursive: true });

  const child = yield* ChildProcess.make(
    "xcrun",
    [
      "swiftc",
      "-parse-as-library",
      "-O",
      "-target",
      `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-macosx26.0`,
      path.resolve(import.meta.dirname, "../native/work-classifier.swift"),
      "-o",
      path.join(directory, "recount-work-classifier"),
    ],
    { stdout: "inherit", stderr: "inherit", extendEnv: true }
  );

  const code = yield* child.exitCode;

  if (code !== 0) {
    return yield* Effect.fail(
      new Error(`Swift compiler exited with status ${code}.`)
    );
  }

  return yield* Effect.void;
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

NodeRuntime.runMain(program);
