import { assert, describe, expect, it } from "@effect/vitest";
import { Effect, Result, Schema } from "effect";
import type { ipcRenderer } from "electron";
import { afterEach, vi } from "vite-plus/test";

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
    expect(exposures).toHaveLength(1);
    const [exposure] = exposures;
    assert.ok(exposure);
    expect(exposure[0]).toBe("recount");
    vi.stubGlobal("window", { recount: exposure[1] });

    const status = {
      captureEnabled: false,
      capture: { phase: "stopped" },
      historyAvailability: "recordingEngineUnavailable",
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

    await expect(
      Effect.runPromise(
        applicationRecordedActivity.getRecordedActivitySummary(
          recordedActivityQuery
        )
      )
    ).resolves.toStrictEqual(summary);

    await expect(
      Effect.runPromise(applicationRecordedActivity.setCaptureEnabled(false))
    ).resolves.toStrictEqual(status);
    await expect(
      Effect.runPromise(applicationRecordedActivity.getCaptureStatus)
    ).resolves.toStrictEqual(status);
    await expect(
      Effect.runPromise(applicationRecordedActivity.retryCapture)
    ).resolves.toStrictEqual(status);
    expect(electronMocks.invoke.mock.calls).toStrictEqual([
      [
        "recordedActivity:getRecordedActivitySummary",
        { query: encodedRecordedActivityQuery },
      ],
      ["recordedActivity:setCaptureEnabled", { enabled: false }],
      ["recordedActivity:getCaptureStatus"],
      ["recordedActivity:retryCapture"],
    ]);
    expect("shutdown" in exposure[1].recordedActivity).toBe(false);
  });
});
