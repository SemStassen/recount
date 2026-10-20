import { createHash } from "node:crypto";
import { createRequire } from "node:module";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path, Schema, Stream } from "effect";
import { ChildProcess } from "effect/process";
import { Arch, build, Platform } from "electron-builder";

import { productionApiDomain } from "../../../deployment/domains.ts";
import { buildStamp, upstreamRevision } from "./screenpipe/config.ts";

class PackagingError extends Schema.TaggedError<PackagingError>()(
  "PackagingError",
  {
    message: Schema.String,
  }
) {}

const program = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (process.platform !== "darwin" || process.arch !== "arm64") {
    return yield* new PackagingError({
      message: "Local packaging requires an Apple Silicon Mac.",
    });
  }

  const desktop = path.resolve(import.meta.dirname, "..");

  // Stage outside the Bun workspace so Builder cannot collect repository tooling.
  const stage = yield* fileSystem.makeTempDirectoryScoped({
    prefix: "recount-package-",
  });

  const output = path.join(desktop, "dist/package");

  const require = createRequire(import.meta.url);

  const backendUrl = new URL(`https://${productionApiDomain}`);

  const run = (command: string, args: Array<string>, shouldCapture = false) =>
    Effect.scoped(
      Effect.gen(function* () {
        const child = yield* ChildProcess.make(command, args, {
          cwd: desktop,
          stdout: shouldCapture ? "pipe" : "inherit",
          stderr: "inherit",
          extendEnv: true,
          env: {
            VITE_BACKEND_URL: backendUrl.origin,
            VITE_POSTHOG_KEY: "",
            VITE_POSTHOG_HOST: "https://eu.i.posthog.com",
          },
        });

        const stdout = shouldCapture
          ? yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
          : "";

        const exitCode = yield* child.exitCode;

        if (exitCode !== 0) {
          return yield* new PackagingError({
            message: `${command} exited with status ${exitCode}.`,
          });
        }

        return stdout;
      })
    );

  yield* run("vp", ["run", "native:stage:ffmpeg"]);

  yield* run("vp", ["run", "native:build:screenpipe"]);

  yield* run("vp", ["run", "native:build:classifier"]);

  // The packaged SPA has an HTTPS root, including when reloading a nested route.
  yield* run("vp", ["build", "--base", "/"]);

  yield* run("vp", ["run", "build:recorder"]);

  for (const directory of ["electron", "renderer", "recorder"]) {
    yield* fileSystem.copy(
      path.join(desktop, "dist", directory),
      path.join(stage, "dist", directory)
    );
  }

  yield* fileSystem.writeFileString(
    path.join(stage, "package.json"),
    JSON.stringify({
      name: "recount-desktop",
      productName: "Recount",
      version: "0.0.0",
      type: "module",
      main: "dist/electron/main.js",
    })
  );

  const nativeDirectory = path.join(stage, "native/screenpipe/darwin");

  yield* fileSystem.makeDirectory(nativeDirectory, { recursive: true });

  const screenpipe = path.join(
    desktop,
    "resources/screenpipe/darwin/screenpipe"
  );

  const screenpipeSourceStamp = yield* buildStamp("release");

  if (
    (yield* fileSystem.readFileString(`${screenpipe}.revision`)) !==
    screenpipeSourceStamp
  ) {
    return yield* new PackagingError({
      message:
        "Screenpipe does not match the local release source/host build stamp.",
    });
  }

  // Include the verified media tools, revision and separate license/provenance notices.
  yield* fileSystem.copy(
    path.join(desktop, "resources/screenpipe"),
    path.join(stage, "native/screenpipe")
  );

  yield* fileSystem.copy(
    path.join(desktop, "resources/work-classifier"),
    path.join(stage, "native/work-classifier")
  );

  const binaries = [
    "screenpipe/darwin/screenpipe",
    "screenpipe/darwin/ffmpeg",
    "screenpipe/darwin/ffprobe",
    "work-classifier/recount-work-classifier",
  ];

  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.forEach is not Array.forEach.
  const nativeArtifacts = yield* Effect.forEach(binaries, (relativePath) =>
    Effect.gen(function* () {
      const binary = path.join(stage, "native", relativePath);

      const architecture = (yield* run(
        "lipo",
        ["-archs", binary],
        true
      )).trim();

      if (architecture !== "arm64") {
        return yield* new PackagingError({
          message: `${relativePath} must be arm64, got ${architecture}.`,
        });
      }

      const libraries = yield* run("otool", ["-L", binary], true);

      for (const line of libraries.split("\n").slice(1)) {
        const [library] = line.trim().split(" ");

        if (
          library !== undefined &&
          library !== "" &&
          !library.startsWith("/usr/lib/") &&
          !library.startsWith("/System/Library/")
        ) {
          return yield* new PackagingError({
            message: `${relativePath} has an unbundled library: ${library}`,
          });
        }
      }

      return {
        path: relativePath,
        architecture,
        buildInputSha256: createHash("sha256")
          .update(yield* fileSystem.readFile(binary))
          .digest("hex"),
      };
    })
  );

  yield* fileSystem.writeFileString(
    path.join(stage, "native/build-manifest.json"),
    JSON.stringify(
      {
        backendUrl: backendUrl.origin,
        screenpipe: {
          upstreamRevision,
          sourceIdentity: screenpipeSourceStamp.trim(),
        },
        nativeArtifacts,
      },
      null,
      2
    )
  );

  const electronVersion = /"version":\s*"(?<version>[^"]+)"/u.exec(
    yield* fileSystem.readFileString(require.resolve("electron/package.json"))
  )?.groups?.version;

  if (electronVersion === undefined) {
    return yield* new PackagingError({
      message: "Cannot determine the installed Electron version.",
    });
  }

  // Builder exposes a Promise API without cancellation; finish it before releasing staging.
  yield* Effect.tryPromise(
    async () =>
      await build({
        projectDir: stage,
        targets: Platform.MAC.createTarget("dir", Arch.arm64),
        config: {
          appId: "dev.recount.desktop.local",
          productName: "Recount",
          electronVersion,
          electronDist: path.join(
            path.dirname(require.resolve("electron/package.json")),
            "dist"
          ),
          directories: { output },
          files: [
            "dist/electron/**",
            "dist/recorder/**",
            "dist/renderer/**",
            "package.json",
          ],
          extraResources: [{ from: path.join(stage, "native"), to: "." }],
          asar: true,
          npmRebuild: false,
          mac: {
            identity: "-",
            hardenedRuntime: false,
            gatekeeperAssess: false,
            binaries: binaries.map((binary) => `Contents/Resources/${binary}`),
            category: "public.app-category.productivity",
            minimumSystemVersion: "26.0",
            extendInfo: {
              NSScreenCaptureUsageDescription:
                "Recount captures on-screen activity locally to help reconstruct your work.",
              NSAccessibilityUsageDescription:
                "Recount reads application and window activity for local work history.",
            },
          },
        },
      })
  ).pipe(Effect.uninterruptible);

  yield* run("codesign", [
    "--verify",
    "--deep",
    "--strict",
    path.join(output, "mac-arm64/Recount.app"),
  ]);

  yield* Effect.log(
    `Local ad-hoc signed application: ${path.join(output, "mac-arm64/Recount.app")}`
  );

  return yield* Effect.void;
});

NodeRuntime.runMain(
  program.pipe(Effect.scoped, Effect.provide(NodeServices.layer))
);
