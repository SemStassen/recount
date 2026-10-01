import { assert, describe, it } from "@effect/vitest";
import { ScreenObservationFailedError } from "@recount/interface/platform";
import { Effect, Result, Schema } from "effect";
import type { ipcRenderer } from "electron";
import { afterEach, expect, expectTypeOf, vi } from "vite-plus/test";

import type { DesktopBridge } from "../../src/desktop/bridge/desktop-bridge.ts";
import { screenObservationIpc } from "../../src/desktop/bridge/screen-observation-ipc.ts";
import type { invokeIpc } from "../../src/desktop/preload/invoke-ipc.ts";
import { desktopScreenObservation } from "../../src/desktop/renderer/screen-observation.ts";

const electronMocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn<(key: string, api: DesktopBridge) => void>(),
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

await import("../../src/desktop/preload/main.ts");

describe("desktop preload bridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("binds channel names to their argument tuples and reply types", () => {
    expectTypeOf<"missing:channel">().not.toExtend<
      Parameters<typeof invokeIpc>[0]
    >();
    expectTypeOf<
      typeof invokeIpc<"screenObservation:getStatus">
    >().parameters.toEqualTypeOf<["screenObservation:getStatus"]>();
    expectTypeOf<
      typeof invokeIpc<"screenObservation:setCapturePreference">
    >().parameters.toEqualTypeOf<
      [
        "screenObservation:setCapturePreference",
        { readonly preference: "enabled" | "paused" },
      ]
    >();
    expectTypeOf<
      typeof invokeIpc<"screenObservation:getStatus">
    >().returns.toEqualTypeOf<
      Promise<typeof screenObservationIpc.getStatus.reply.Encoded>
    >();
    expectTypeOf<
      typeof invokeIpc<"screenObservation:getActivitySummary">
    >().returns.toEqualTypeOf<
      Promise<typeof screenObservationIpc.getActivitySummary.reply.Encoded>
    >();
  });

  it("exposes typed operations and forwards their channels, arguments, and replies", async () => {
    assert.strictEqual(electronMocks.exposeInMainWorld.mock.calls.length, 1);
    const [exposure] = electronMocks.exposeInMainWorld.mock.calls;
    assert.ok(exposure);
    assert.strictEqual(exposure[0], "recount");
    const bridge = exposure[1].screenObservation;

    expectTypeOf(bridge.getStatus).returns.toEqualTypeOf<
      Promise<typeof screenObservationIpc.getStatus.reply.Encoded>
    >();
    expectTypeOf(bridge.getActivitySummary).returns.toEqualTypeOf<
      Promise<typeof screenObservationIpc.getActivitySummary.reply.Encoded>
    >();
    expectTypeOf(bridge.setCapturePreference).returns.toEqualTypeOf<
      Promise<typeof screenObservationIpc.setCapturePreference.reply.Encoded>
    >();

    const reply = Schema.encodeSync(screenObservationIpc.getStatus.reply)(
      Result.fail(new ScreenObservationFailedError())
    );

    electronMocks.invoke.mockResolvedValue(reply);

    assert.strictEqual(await bridge.getStatus(), reply);
    assert.strictEqual(await bridge.retryCapture(), reply);
    assert.strictEqual(
      await bridge.setCapturePreference({ preference: "enabled" }),
      reply
    );

    assert.strictEqual(await bridge.getActivitySummary({ query: {} }), reply);
    const query = { start: "2026-09-16T10:00:00Z" };
    assert.strictEqual(await bridge.getActivitySummary({ query }), reply);

    expect(electronMocks.invoke.mock.calls).toStrictEqual([
      ["screenObservation:getStatus"],
      ["screenObservation:retryCapture"],
      ["screenObservation:setCapturePreference", { preference: "enabled" }],
      ["screenObservation:getActivitySummary", { query: {} }],
      ["screenObservation:getActivitySummary", { query }],
    ]);
  });

  it("rejects non-JSON transport replies", async () => {
    const [exposure] = electronMocks.exposeInMainWorld.mock.calls;
    assert.ok(exposure);
    electronMocks.invoke.mockResolvedValueOnce(1n);

    await expect(exposure[1].screenObservation.getStatus()).rejects.toThrow(
      "Expected"
    );
  });

  it("adapts UI arguments to shared request objects through the preload bridge", async () => {
    const [exposure] = electronMocks.exposeInMainWorld.mock.calls;
    assert.ok(exposure);
    vi.stubGlobal("window", { recount: exposure[1] });

    const status = {
      capturePreference: "paused",
      collector: "stopped",
      historyAvailability: "unavailableWhilePaused",
    } as const;

    const summary = { apps: [] };

    const summaryReply = Schema.encodeSync(
      screenObservationIpc.getActivitySummary.reply
    )(Result.succeed(summary));

    const statusReply = Schema.encodeSync(
      screenObservationIpc.setCapturePreference.reply
    )(Result.succeed(status));

    electronMocks.invoke.mockClear();
    electronMocks.invoke
      .mockResolvedValueOnce(summaryReply)
      .mockResolvedValueOnce(summaryReply)
      .mockResolvedValueOnce(statusReply);

    assert.deepStrictEqual(
      await Effect.runPromise(desktopScreenObservation.getActivitySummary()),
      summary
    );
    const query = { start: "2026-09-16T10:00:00Z" };
    assert.deepStrictEqual(
      await Effect.runPromise(
        desktopScreenObservation.getActivitySummary(query)
      ),
      summary
    );
    assert.deepStrictEqual(
      await Effect.runPromise(
        desktopScreenObservation.setCapturePreference("paused")
      ),
      status
    );
    expect(electronMocks.invoke.mock.calls).toStrictEqual([
      ["screenObservation:getActivitySummary", { query: {} }],
      ["screenObservation:getActivitySummary", { query }],
      ["screenObservation:setCapturePreference", { preference: "paused" }],
    ]);
    assert.isFalse("shutdown" in exposure[1].screenObservation);
  });
});
