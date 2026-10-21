import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { Effect, Schedule } from "effect";
import { _electron as electron } from "playwright";

import { applicationIpc } from "../src/application/bridge/application-bridge.ts";
import { RecorderTransportError } from "../src/shared/recorder-connection/protocol.ts";

if (process.platform !== "darwin" || process.arch !== "arm64") {
  throw new Error("The packaged smoke test requires Apple Silicon macOS.");
}

const executablePath = path.resolve(
  import.meta.dirname,
  "../dist/package/mac-arm64/Recount.app/Contents/MacOS/Recount"
);

// Custom packaged executables need the same loader Playwright adds automatically
// when launching its own Electron binary. Keep this paired with the pinned version.
const playwrightRequire = createRequire(import.meta.resolve("playwright"));

const loader = path.join(
  path.dirname(playwrightRequire.resolve("playwright-core/package.json")),
  "lib/server/electron/loader.js"
);

const data = await mkdtemp(path.join(tmpdir(), "recount-packaged-smoke-"));

const env = {
  RECOUNT_DESKTOP_DATA_DIR: data,
  PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
};

try {
  await writeFile(
    path.join(data, "recorder-preferences.json"),
    JSON.stringify({ captureEnabled: false }),
    { mode: 0o600 }
  );

  const recorder = await electron.launch({
    executablePath,
    args: ["-r", loader, "--recorder"],
    env,
    timeout: 30_000,
  });

  try {
    const resources = await recorder.evaluate(({ app }) => {
      if (!app.isPackaged) {
        throw new Error("Expected the packaged recorder.");
      }

      if (process.arch !== "arm64") {
        throw new Error("Expected Apple Silicon.");
      }

      return process.resourcesPath;
    });

    await Promise.all([
      access(path.join(resources, "screenpipe/darwin/screenpipe")),
      access(path.join(resources, "screenpipe/licenses/LICENSE.md")),
      access(path.join(resources, "screenpipe/licenses/UPSTREAM.md")),
      access(path.join(resources, "screenpipe/licenses/ffmpeg/LICENSE.md")),
      access(path.join(resources, "screenpipe/licenses/ffmpeg/COPYING.GPLv2")),
      access(path.join(resources, "screenpipe/licenses/ffmpeg/PROVENANCE.md")),
      access(path.join(resources, "work-classifier/recount-work-classifier")),
    ]);

    const recordingEngine = execFileSync(
      path.join(resources, "screenpipe/darwin/screenpipe"),
      ["--version"],
      { timeout: 15_000, encoding: "utf-8" }
    );

    assert.match(recordingEngine, /screenpipe/iu);

    // Exercise the same H.265 encoding and frame extraction dependencies as
    // snapshot compaction, using synthetic pixels and no developer PATH/HOME.
    const runMedia = (
      name: "ffmpeg" | "ffprobe",
      args: ReadonlyArray<string>
    ) =>
      execFileSync(path.join(resources, "screenpipe/darwin", name), args, {
        env: { PATH: env.PATH },
        encoding: "utf-8",
        timeout: 30_000,
        stdio: ["ignore", "pipe", "pipe"],
      });

    for (const name of ["ffmpeg", "ffprobe"] as const) {
      assert.match(
        runMedia(name, ["-version"]),
        new RegExp(`^${name} version 8\\.0 `, "u")
      );
    }

    const video = path.join(data, "synthetic.mp4");
    runMedia("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-nostdin",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=64x64:r=1",
      "-frames:v",
      "2",
      "-c:v",
      "libx265",
      "-x265-params",
      "pools=1:frame-threads=1",
      "-tag:v",
      "hvc1",
      video,
    ]);
    assert.match(
      runMedia("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-count_frames",
        "-show_entries",
        "stream=width,height,nb_read_frames",
        "-of",
        "csv=p=0",
        video,
      ]),
      /^64,64,2\s*$/u
    );
    const frame = path.join(data, "synthetic.jpg");
    runMedia("ffmpeg", [
      "-hide_banner",
      "-loglevel",
      "error",
      "-nostdin",
      "-y",
      "-i",
      video,
      "-frames:v",
      "1",
      frame,
    ]);
    const jpeg = await readFile(frame);

    assert.deepEqual(jpeg.subarray(0, 2), Buffer.from([0xff, 0xd8]));

    const dashboard = await electron.launch({
      executablePath,
      args: ["-r", loader],
      env,
      timeout: 30_000,
    });

    const dashboardProcess = dashboard.process();

    try {
      const page = await dashboard.firstWindow();
      const rendererErrors: Array<string> = [];
      page.on("pageerror", (error) => {
        rendererErrors.push(error.message);
        process.stderr.write(`Packaged renderer error: ${error.message}\n`);
      });
      await page.waitForFunction(() => window.recount !== undefined);
      await page.locator("#root > *").first().waitFor({ state: "attached" });

      const status = await Effect.runPromise(
        Effect.tryPromise(
          async () =>
            await page.evaluate(async () => {
              if (window.recount === undefined) {
                throw new Error("Preload bridge did not load.");
              }

              return await window.recount.recordedActivity.getCaptureStatus();
            })
        ).pipe(
          Effect.flatMap(
            applicationIpc.recordedActivity.getCaptureStatus.decode
          ),
          Effect.filterOrFail(
            (value) => value.historyAvailability === "available",
            () =>
              new RecorderTransportError({
                cause: "History service is still starting",
              })
          ),
          Effect.retry(Schedule.spaced("100 millis")),
          Effect.timeout("15 seconds")
        )
      );

      assert.deepEqual(rendererErrors, []);
      assert.equal(status.captureEnabled, false);
      assert.equal(status.capture.phase, "stopped");
      assert.equal(status.historyAvailability, "available");
      await dashboard.close();
      assert.equal(recorder.process().exitCode, null);
    } finally {
      if (dashboardProcess.exitCode === null) {
        await dashboard.close();
      }
    }
  } finally {
    await recorder.close();
  }
} finally {
  await rm(data, { recursive: true, force: true });
}

process.stdout.write(
  "Packaged app smoke passed: Apple Silicon, native resources/notices, synthetic H.265 encode/probe/JPEG extraction, renderer/preload IPC, recorder HTTP RPC, and independent recorder lifetime. Capture remained disabled.\n"
);
