import { execFileSync } from "node:child_process";
import { access, cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { packager } from "@electron/packager";
import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";
import electronPackage from "electron/package.json" with { type: "json" };
import { loadEnv } from "vite-plus";

if (process.platform !== "darwin" || process.arch !== "arm64") {
  throw new Error("Packaging currently targets Apple Silicon macOS.");
}

const desktop = path.resolve(import.meta.dirname, "..");

const frontend = loadEnv("production", path.resolve(desktop, "../.."), "VITE_");

if (
  !Schema.is(
    Schema.Struct({
      VITE_BACKEND_URL: HttpUrlString,
      VITE_POSTHOG_HOST: HttpUrlString,
      VITE_POSTHOG_KEY: Schema.optionalKey(Schema.NonEmptyString),
    })
  )(frontend)
) {
  throw new Error(
    "Packaging requires valid VITE_BACKEND_URL and VITE_POSTHOG_HOST in .env.production or the environment. See the desktop build guide."
  );
}

if (
  process.argv.length > 3 ||
  (process.argv[2] !== undefined && process.argv[2] !== "check")
) {
  throw new Error("Usage: package-macos.ts [check]");
}

if (process.argv[2] !== "check") {
  const staging = await mkdtemp(path.join(tmpdir(), "recount-package-"));

  try {
    await cp(
      path.join(desktop, "dist/electron"),
      path.join(staging, "dist/electron"),
      { recursive: true }
    );
    await cp(
      path.join(desktop, "dist/recorder"),
      path.join(staging, "dist/recorder"),
      { recursive: true }
    );
    await cp(
      path.join(desktop, "dist/renderer"),
      path.join(staging, "dist/renderer"),
      { recursive: true }
    );
    await writeFile(
      path.join(staging, "package.json"),
      JSON.stringify({
        name: "recount-desktop",
        version: "0.0.0",
        type: "module",
        main: "dist/electron/main.js",
      })
    );

    // Require the staged tools and notices even when invoking this script directly.
    await Promise.all(
      [
        "darwin/ffmpeg",
        "darwin/ffprobe",
        "licenses/ffmpeg/LICENSE.md",
        "licenses/ffmpeg/COPYING.GPLv2",
        "licenses/ffmpeg/PROVENANCE.md",
      ].map(async (filename) => {
        await access(path.join(desktop, "resources/screenpipe", filename));
      })
    );

    const outputs = await packager({
      dir: staging,
      name: "Recount",
      executableName: "Recount",
      appBundleId: "com.recount.desktop",
      platform: "darwin",
      arch: "arm64",
      electronVersion: electronPackage.version,
      out: path.join(desktop, "dist/package"),
      overwrite: true,
      asar: true,
      prune: false,
      extraResource: [
        path.join(desktop, "resources/screenpipe"),
        path.join(desktop, "resources/work-classifier"),
      ],
      osxSign: {
        identity: "-",
        identityValidation: false,
        // Local/CI ad-hoc signing has no Developer ID team for library validation.
        // Hardened, notarized distribution belongs to the future release signer.
        optionsForFile: () => ({ hardenedRuntime: false }),
      },
    });

    // Packager can warn and continue after signing errors; never accept that artifact.
    for (const output of outputs) {
      execFileSync(
        "codesign",
        ["--verify", "--deep", "--strict", path.join(output, "Recount.app")],
        { stdio: "inherit" }
      );
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
