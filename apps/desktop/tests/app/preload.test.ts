import { assert, describe, it } from "@effect/vitest";
import { ScreenObservationFailedError } from "@recount/interface/platform";
import { Result, Schema } from "effect";
import type { ipcRenderer } from "electron";
import { expect, expectTypeOf, vi } from "vite-plus/test";

import type { DesktopPreloadApi } from "../../src/app/ipc-contract.ts";
import type { invoke } from "../../src/app/ipc-renderer.ts";
import { screenObservationIpc } from "../../src/app/screen-observation/ipc-contract.ts";

const electronMocks = vi.hoisted(() => ({
  exposeInMainWorld: vi.fn<(key: string, api: DesktopPreloadApi) => void>(),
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

await import("../../src/app/preload.ts");

describe("desktop preload bridge", () => {
  it("binds channel names to their argument tuples and reply types", () => {
    expectTypeOf<"missing:channel">().not.toExtend<
      Parameters<typeof invoke>[0]
    >();
    expectTypeOf<
      typeof invoke<"screenObservation:getStatus">
    >().parameters.toEqualTypeOf<["screenObservation:getStatus"]>();
    expectTypeOf<
      typeof invoke<"screenObservation:setCapturePreference">
    >().parameters.toEqualTypeOf<
      ["screenObservation:setCapturePreference", "enabled" | "paused"]
    >();
    expectTypeOf<
      typeof invoke<"screenObservation:getStatus">
    >().returns.toEqualTypeOf<
      Promise<typeof screenObservationIpc.getStatus.reply.Encoded>
    >();
    expectTypeOf<
      typeof invoke<"screenObservation:getActivitySummary">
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
    assert.strictEqual(await bridge.setCapturePreference("enabled"), reply);

    const authorization = {
      state: "authorized",
      userId: "user-1",
      expiresAt: "2026-09-16T12:00:00Z",
    } as const;

    assert.strictEqual(await bridge.syncSession(authorization), reply);
    assert.strictEqual(await bridge.getActivitySummary(), reply);
    const query = { start: "2026-09-16T10:00:00Z" };
    assert.strictEqual(await bridge.getActivitySummary(query), reply);

    expect(electronMocks.invoke.mock.calls).toStrictEqual([
      ["screenObservation:getStatus"],
      ["screenObservation:retryCapture"],
      ["screenObservation:setCapturePreference", "enabled"],
      ["screenObservation:syncSession", authorization],
      ["screenObservation:getActivitySummary", {}],
      ["screenObservation:getActivitySummary", query],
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
});
