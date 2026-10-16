import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path } from "effect";
import { ChildProcess } from "effect/process";

const program = Effect.gen(function* () {
  if (process.platform !== "darwin") {
    return yield* Effect.die(
      new Error(
        "The Apple work classifier requires macOS and the macOS 26 SDK."
      )
    );
  }

  const mode = process.argv[2] ?? "build";

  if (process.argv.length > 3 || (mode !== "build" && mode !== "check")) {
    return yield* Effect.die(
      new Error("Usage: build-work-classifier.ts [build|check]")
    );
  }

  const path = yield* Path.Path;
  const fileSystem = yield* FileSystem.FileSystem;

  const directory = path.resolve(
    import.meta.dirname,
    "../resources/work-classifier"
  );

  if (mode === "build") {
    yield* fileSystem.makeDirectory(directory, { recursive: true });
  }

  const modeArguments =
    mode === "check"
      ? ["-typecheck"]
      : ["-O", "-o", path.join(directory, "recount-work-classifier")];

  const child = yield* ChildProcess.make(
    "xcrun",
    [
      "swiftc",
      "-parse-as-library",
      ...modeArguments,
      "-target",
      `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-macosx26.0`,
      path.resolve(import.meta.dirname, "../native/work-classifier.swift"),
    ],
    { stdout: "inherit", stderr: "inherit", extendEnv: true }
  );

  const code = yield* child.exitCode;

  if (code !== 0) {
    return yield* Effect.die(
      new Error(`Swift compiler exited with status ${code}.`)
    );
  }

  return yield* Effect.void;
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer));

NodeRuntime.runMain(program);
