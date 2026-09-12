import { spawn } from "node:child_process";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { vi } from "vite-plus/test";

import { makeTrackerConnection } from "../src/tracker/transport.ts";

const fixturePath = fileURLToPath(
  new URL("fixtures/fake-screenpipe.ts", import.meta.url)
);
const trackerEntry = fileURLToPath(
  new URL("../src/tracker/main.ts", import.meta.url)
);

const waitForExit = async (
  child: ReturnType<typeof spawn>
): Promise<number | null> =>
  // oxlint-disable-next-line promise/avoid-new -- ChildProcess exit is callback-based.
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", resolve);
  });

describe("tracker process lifecycle", () => {
  it("outlives dashboard clients and prevents duplicate collectors", async () => {
    const dataDirectory = await mkdtemp(
      path.join(tmpdir(), "recount-tracker-process-")
    );
    const startsPath = path.join(dataDirectory, "collector-starts.txt");
    await chmod(fixturePath, 0o755);
    await writeFile(
      path.join(dataDirectory, "tracker-state.json"),
      JSON.stringify({
        capturePreference: "enabled",
        authorization: {
          state: "authorized",
          userId: "user-1",
          expiresAt: "2099-01-01T00:00:00.000Z",
        },
      })
    );
    const environment = {
      ...process.env,
      RECOUNT_DESKTOP_DATA_DIR: dataDirectory,
      SCREENPIPE_EXECUTABLE: fixturePath,
    };
    const first = spawn("bun", [trackerEntry], {
      cwd: path.resolve(path.dirname(trackerEntry), "../.."),
      env: environment,
      stdio: "ignore",
    });
    try {
      const firstDashboard = makeTrackerConnection(dataDirectory);
      await vi.waitFor(
        async () => {
          const reply = await Effect.runPromise(
            firstDashboard.call({ method: "getStatus", payload: {} })
          );
          assert.deepStrictEqual(reply, {
            ok: true,
            value: {
              capturePreference: "enabled",
              authorization: "authorized",
              collector: "running",
              historyAvailability: "available",
            },
          });
        },
        { timeout: 5000 }
      );

      const second = spawn("bun", [trackerEntry], {
        cwd: path.resolve(path.dirname(trackerEntry), "../.."),
        env: environment,
        stdio: "ignore",
      });
      assert.strictEqual(await waitForExit(second), 0);

      const secondDashboard = makeTrackerConnection(dataDirectory);
      assert.deepStrictEqual(
        await Effect.runPromise(
          secondDashboard.call({ method: "getStatus", payload: {} })
        ),
        {
          ok: true,
          value: {
            capturePreference: "enabled",
            authorization: "authorized",
            collector: "running",
            historyAvailability: "available",
          },
        }
      );
      assert.strictEqual(first.exitCode, null);
      const starts = await readFile(startsPath, "utf-8");
      assert.strictEqual(starts.trim().split("\n").length, 1);

      await Effect.runPromise(
        secondDashboard.call({ method: "shutdown", payload: {} })
      );
      assert.strictEqual(await waitForExit(first), 0);
    } finally {
      if (first.exitCode === null) {
        first.kill("SIGTERM");
        await waitForExit(first);
      }
      await rm(dataDirectory, { recursive: true, force: true });
    }
  }, 15_000);
});
