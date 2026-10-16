import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

import { Effect, Schedule } from "effect";
import { _electron as electron } from "playwright";

import { applicationIpc } from "../src/application/bridge/application-bridge.ts";

if (process.platform !== "darwin" || process.arch !== "arm64") {
  throw new Error("The packaged smoke test requires Apple Silicon macOS.");
}

const executablePath = path.resolve(
  import.meta.dirname,
  "../dist/package/Recount-darwin-arm64/Recount.app/Contents/MacOS/Recount"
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
      access(path.join(resources, "work-classifier/recount-work-classifier")),
    ]);

    const collector = execFileSync(
      path.join(resources, "screenpipe/darwin/screenpipe"),
      ["--version"],
      { timeout: 15_000, encoding: "utf-8" }
    );

    assert.match(collector, /screenpipe/iu);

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
          Effect.retry(Schedule.spaced("100 millis")),
          Effect.timeout("15 seconds")
        )
      );

      assert.deepEqual(rendererErrors, []);
      assert.equal(status.captureEnabled, false);
      assert.equal(status.captureState, "stopped");
      assert.equal(status.historyAvailability, "unavailableWhileDisabled");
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
  "Packaged app smoke passed: Apple Silicon, native resources/notices, renderer/preload IPC, recorder HTTP RPC, and independent recorder lifetime. Capture remained disabled.\n"
);
