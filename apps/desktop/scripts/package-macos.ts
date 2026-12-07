import { createRequire } from "node:module";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { analyticsBuildEnv } from "@recount/app-ui/analytics-build-env";
import {
  productionClientApiDomain,
  productionUploadsDomain,
} from "@recount/deployment/domains";
import {
  ConfigProvider,
  Effect,
  FileSystem,
  Layer,
  Path,
  Stream,
} from "effect";
import { Digest } from "effect/crypto";
import { Hex } from "effect/encoding";
import { ChildProcess } from "effect/process";
import { Arch, build, Platform } from "electron-builder";

import desktopPackage from "../package.json" with { type: "json" };
import { upstreamRevision } from "./screenpipe/config.ts";

const program = Effect.gen(function* () {
  const digest = yield* Digest.Digest;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (process.platform !== "darwin" || process.arch !== "arm64") {
    return yield* Effect.die(
      new Error("Local packaging requires an Apple Silicon Mac.")
    );
  }

  const desktop = path.resolve(import.meta.dirname, "..");

  // The app reports to production, so it is built with the production analytics settings.
  const analyticsEnv = yield* analyticsBuildEnv({ isRelease: true }).pipe(
    Effect.provide(
      ConfigProvider.layer(
        ConfigProvider.fromDotEnv({
          path: path.join(desktop, "../../.env.production"),
        })
      )
    )
  );

  // Stage outside the Bun workspace so Builder cannot collect repository tooling.
  const stage = yield* fileSystem.makeTempDirectoryScoped({
    prefix: "recount-package-",
  });

  const output = path.join(desktop, "dist/package");

  const require = createRequire(import.meta.url);

  const backendUrl = new URL(`https://${productionClientApiDomain}`);
  const uploadsUrl = new URL(`https://${productionUploadsDomain}`);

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
            VITE_UPLOADS_URL: uploadsUrl.origin,
            ...analyticsEnv,
          },
        });

        const stdout = shouldCapture
          ? yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
          : "";

        const exitCode = yield* child.exitCode;

        if (exitCode !== 0) {
          return yield* Effect.die(
            new Error(`${command} exited with status ${exitCode}.`)
          );
        }

        return stdout;
      })
    );

  yield* run("vp", ["run", "native:stage:ffmpeg"]);

  yield* run("vp", ["run", "native:build:screenpipe"]);

  yield* run("vp", ["run", "native:build:classifier"]);

  // The packaged SPA has an HTTPS root, including when reloading a nested route.
  yield* run("vp", ["build", "--base", "/"]);

  for (const directory of ["electron", "renderer"]) {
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
      // The renderer sends this version to the core, so the installed app reports the same one.
      version: desktopPackage.version,
      type: "module",
      main: "dist/electron/index.js",
    })
  );

  const nativeDirectory = path.join(stage, "native/screenpipe/darwin");

  yield* fileSystem.makeDirectory(nativeDirectory, { recursive: true });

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

  const nativeArtifacts = yield* Effect.forEach(
    binaries,
    (relativePath) =>
      Effect.gen(function* () {
        const binary = path.join(stage, "native", relativePath);

        const architecture = (yield* run(
          "lipo",
          ["-archs", binary],
          true
        )).trim();

        if (architecture !== "arm64") {
          return yield* Effect.die(
            new Error(`${relativePath} must be arm64, got ${architecture}.`)
          );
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
            return yield* Effect.die(
              new Error(`${relativePath} has an unbundled library: ${library}`)
            );
          }
        }

        const binaryContents = yield* fileSystem.readFile(binary);

        const sha256 = yield* digest.digest(Digest.sha256, binaryContents);

        return {
          path: relativePath,
          architecture,
          buildInputSha256: Hex.encode(sha256),
        };
      }),
    { concurrency: 1 }
  );

  yield* fileSystem.writeFileString(
    path.join(stage, "native/build-manifest.json"),
    JSON.stringify(
      {
        backendUrl: backendUrl.origin,
        screenpipe: {
          upstreamRevision,
          commit: (yield* run("git", ["rev-parse", "HEAD"], true)).trim(),
          hasLocalChanges:
            (yield* run(
              "git",
              ["status", "--porcelain", "--", "native/screenpipe"],
              true
            )).trim() !== "",
        },
        nativeArtifacts,
      },
      null,
      2
    )
  );

  const electronPackageJson = yield* fileSystem.readFileString(
    require.resolve("electron/package.json")
  );

  const electronVersion = /"version":\s*"(?<version>[^"]+)"/u.exec(
    electronPackageJson
  )?.groups?.version;

  if (electronVersion === undefined) {
    return yield* Effect.die(
      new Error("Cannot determine the installed Electron version.")
    );
  }

  // Builder has a Promise API without cancellation. Let it finish before staging is released.
  yield* Effect.tryPromise(
    async () =>
      await build({
        projectDir: stage,
        targets: Platform.MAC.createTarget("dir", Arch.arm64),
        config: {
          appId: "dev.recount.desktop.local",
          productName: "Recount",
          electronVersion,
          directories: { output },
          files: ["dist/electron/**", "dist/renderer/**", "package.json"],
          extraResources: [{ from: path.join(stage, "native"), to: "." }],
          asar: true,
          npmRebuild: false,
          mac: {
            // Staging has no build/ directory, so Builder needs the icon path or uses Electron's.
            // Builder compiles the Icon Composer icon with Xcode's actool.
            icon: path.join(desktop, "resources/app-icon.icon"),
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
  program.pipe(
    Effect.scoped,
    Effect.provide(Layer.merge(NodeServices.layer, NodeCrypto.layerDigest))
  )
);
