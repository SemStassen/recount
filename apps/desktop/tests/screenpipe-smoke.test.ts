import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { vi } from "vite-plus/test";

import { ScreenObservationGetActivitySummaryReply } from "../src/screen-observation/ipc-contract.ts";
import { makeTrackerConnection } from "../src/tracker/transport.ts";

const desktopDirectory = fileURLToPath(new URL("..", import.meta.url));
const trackerEntry = path.join(desktopDirectory, "src", "tracker", "main.ts");
const executablePath = path.join(
  desktopDirectory,
  "resources",
  "screenpipe",
  process.platform,
  process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
);

const waitForExit = async (
  child: ReturnType<typeof spawn>
): Promise<number | null> =>
  // oxlint-disable-next-line promise/avoid-new -- ChildProcess exit is callback-based.
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", resolve);
  });

describe.skipIf(process.env.RUN_SCREENPIPE_SMOKE !== "1")(
  "real Screenpipe smoke",
  () => {
    it("collects authorized activity and stops the collector when paused", async () => {
      const dataDirectory = await mkdtemp(
        path.join(tmpdir(), "recount-screenpipe-smoke-")
      );
      await writeFile(
        path.join(dataDirectory, "tracker-state.json"),
        JSON.stringify({
          capturePreference: "enabled",
          authorization: {
            state: "authorized",
            userId: "smoke-test-user",
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          },
        })
      );
      const tracker = spawn("bun", [trackerEntry], {
        cwd: desktopDirectory,
        env: {
          ...process.env,
          RECOUNT_DESKTOP_DATA_DIR: dataDirectory,
          SCREENPIPE_EXECUTABLE: executablePath,
        },
        stdio: "ignore",
      });
      try {
        const connection = makeTrackerConnection(dataDirectory);
        await vi.waitFor(
          async () => {
            const reply = await Effect.runPromise(
              connection.call({ method: "getStatus", payload: {} })
            );
            assert.deepNestedInclude(reply, {
              ok: true,
              value: { collector: "running" },
            });
          },
          { timeout: 15_000, interval: 250 }
        );

        await Effect.runPromise(Effect.sleep("5 seconds"));
        const activity = await Effect.runPromise(
          connection.call({
            method: "getActivitySummary",
            payload: { query: {} },
          })
        );
        const decodedActivity = await Schema.decodeUnknownPromise(
          ScreenObservationGetActivitySummaryReply
        )(activity);
        assert.isTrue(decodedActivity.ok);
        if (decodedActivity.ok) {
          assert.isAbove(
            decodedActivity.value.apps.length,
            0,
            "Expected Screenpipe to observe at least one application."
          );
        }

        const paused = await Effect.runPromise(
          connection.call({
            method: "setCapturePreference",
            payload: { preference: "paused" },
          })
        );
        assert.deepNestedInclude(paused, {
          ok: true,
          value: {
            capturePreference: "paused",
            collector: "stopped",
            historyAvailability: "unavailableWhilePaused",
          },
        });

        // History is intentionally unavailable while paused. Re-enable capture,
        // then query the fully paused interval to prove that no activity was added.
        await Effect.runPromise(Effect.sleep("1 second"));
        const pausedIntervalStart = new Date().toISOString();
        await Effect.runPromise(Effect.sleep("2 seconds"));
        const pausedIntervalEnd = new Date().toISOString();
        await Effect.runPromise(
          connection.call({
            method: "setCapturePreference",
            payload: { preference: "enabled" },
          })
        );
        await vi.waitFor(
          async () => {
            const reply = await Effect.runPromise(
              connection.call({ method: "getStatus", payload: {} })
            );
            assert.deepNestedInclude(reply, {
              ok: true,
              value: { collector: "running" },
            });
          },
          { timeout: 15_000, interval: 250 }
        );
        const pausedActivity = await Effect.runPromise(
          connection.call({
            method: "getActivitySummary",
            payload: {
              query: { start: pausedIntervalStart, end: pausedIntervalEnd },
            },
          })
        );
        const decodedPausedActivity = await Schema.decodeUnknownPromise(
          ScreenObservationGetActivitySummaryReply
        )(pausedActivity);
        assert.isTrue(decodedPausedActivity.ok);
        if (decodedPausedActivity.ok) {
          assert.isEmpty(
            decodedPausedActivity.value.apps,
            "Expected no activity to be recorded during the paused interval."
          );
        }

        await Effect.runPromise(
          connection.call({ method: "shutdown", payload: {} })
        );
        assert.strictEqual(await waitForExit(tracker), 0);
      } finally {
        if (tracker.exitCode === null) {
          tracker.kill("SIGTERM");
          await waitForExit(tracker);
        }
        await rm(dataDirectory, { recursive: true, force: true });
      }
    }, 60_000);
  }
);
