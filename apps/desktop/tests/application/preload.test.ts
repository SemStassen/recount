import { assert, describe, it } from "@effect/vitest";
import { Effect, Result, Schema } from "effect";
import type { ipcRenderer } from "electron";
import { afterEach, expect, vi } from "vite-plus/test";

import type { ApplicationBridge } from "../../src/application/bridge/application-bridge.ts";
import { applicationIpc } from "../../src/application/bridge/application-bridge.ts";
import { applicationRecordedActivity } from "../../src/application/renderer/recorded-activity.ts";
import {
  recordedActivityQuery,
  encodedRecordedActivityQuery,
} from "../fixtures/recorded-activity-query.ts";
import { emptyRecordedActivitySummary } from "../fixtures/recorded-activity-summary.ts";

const { recordedActivity: recordedActivityIpc } = applicationIpc;

const electronMocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn<(key: string, api: ApplicationBridge) => void>(),
  invoke: vi.fn<typeof ipcRenderer.invoke>(),
}));

vi.mock(import("electron"), async (importOriginal) => {
  const electron = await importOriginal();

  return {
    ...electron,
    contextBridge: {
      ...electron.contextBridge,
      exposeInMainWorld: electronMocks.exposeInMainWorld,
    },
    ipcRenderer: {
      ...electron.ipcRenderer,
      invoke: electronMocks.invoke,
    },
  };
});

await import("../../src/application/preload/main.ts");

// Vitest 5 clears mock call history before each test; capture startup exposure.
const exposures = [...electronMocks.exposeInMainWorld.mock.calls];

describe("desktop preload bridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects non-JSON transport replies", async () => {
    const [exposure] = exposures;
    assert.ok(exposure);
    electronMocks.invoke.mockResolvedValueOnce(1n);

    await expect(
      exposure[1].recordedActivity.getCaptureStatus()
    ).rejects.toThrow("Expected");
  });

  it("adapts UI arguments to shared request objects through the preload bridge", async () => {
    assert.strictEqual(exposures.length, 1);
    const [exposure] = exposures;
    assert.ok(exposure);
    assert.strictEqual(exposure[0], "recount");
    vi.stubGlobal("window", { recount: exposure[1] });

    const status = {
      captureEnabled: false,
      captureState: "stopped",
      historyAvailability: "unavailableWhileDisabled",
    } as const;

    const summary = emptyRecordedActivitySummary;

    const summaryReply = Schema.encodeSync(
      recordedActivityIpc.getRecordedActivitySummary.reply
    )(Result.succeed(summary));

    const statusReply = Schema.encodeSync(
      recordedActivityIpc.setCaptureEnabled.reply
    )(Result.succeed(status));

    electronMocks.invoke.mockClear();
    electronMocks.invoke
      .mockResolvedValueOnce(summaryReply)
      .mockResolvedValueOnce(statusReply)
      .mockResolvedValueOnce(statusReply)
      .mockResolvedValueOnce(statusReply);

    assert.deepStrictEqual(
      await Effect.runPromise(
        applicationRecordedActivity.getRecordedActivitySummary(
          recordedActivityQuery
        )
      ),
      summary
    );

    assert.deepStrictEqual(
      await Effect.runPromise(
        applicationRecordedActivity.setCaptureEnabled(false)
      ),
      status
    );
    assert.deepStrictEqual(
      await Effect.runPromise(applicationRecordedActivity.getCaptureStatus()),
      status
    );
    assert.deepStrictEqual(
      await Effect.runPromise(applicationRecordedActivity.retryCapture()),
      status
    );
    expect(electronMocks.invoke.mock.calls).toStrictEqual([
      [
        "recordedActivity:getRecordedActivitySummary",
        { query: encodedRecordedActivityQuery },
      ],
      ["recordedActivity:setCaptureEnabled", { enabled: false }],
      ["recordedActivity:getCaptureStatus"],
      ["recordedActivity:retryCapture"],
    ]);
    assert.isFalse("shutdown" in exposure[1].recordedActivity);
  });
});
