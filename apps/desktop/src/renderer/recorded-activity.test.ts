import { assert, describe, expect, it } from "@effect/vitest";
import { RecordedActivityFailedError } from "@recount/app-ui/host";
import { Cause, Effect, Exit, Result, Schema } from "effect";
import { afterEach, vi } from "vite-plus/test";

import { desktopIpc } from "../ipc/contracts.ts";
import { desktopRecordedActivity } from "./recorded-activity.ts";

const { recordedActivity: recordedActivityIpc } = desktopIpc;

const installBridge = (reply: Schema.Json) => {
  vi.stubGlobal("window", {
    recount: {
      recordedActivity: {
        getCaptureStatus: async () => await Promise.resolve(reply),
        retryCapture: async () => await Promise.resolve(reply),
        setCaptureEnabled: async () => await Promise.resolve(reply),
      },
    },
  });
};

const failedReply = Schema.encodeSync(recordedActivityIpc.retryCapture.reply)(
  Result.fail(new RecordedActivityFailedError())
);

describe("desktop recorded-activity adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a defect when the preload bridge is absent", async () => {
    vi.stubGlobal("window", {});

    const exit = await Effect.runPromiseExit(
      desktopRecordedActivity.getCaptureStatus
    );

    assert.ok(Exit.isFailure(exit));
    expect(Cause.hasDies(exit.cause)).toBe(true);
  });

  it("maps malformed replies to an expected failure", async () => {
    installBridge({
      // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- Deliberately malformed wire payload tests runtime validation.
      _tag: "Success",
      success: { captureEnabled: "sometimes" },
    });

    const error = await Effect.runPromise(
      desktopRecordedActivity.getCaptureStatus.pipe(Effect.flip)
    );

    expect(error).toBeInstanceOf(RecordedActivityFailedError);
  });

  it("decodes expected errors from the wire", async () => {
    installBridge(failedReply);

    const error = await Effect.runPromise(
      desktopRecordedActivity.setCaptureEnabled(true).pipe(Effect.flip)
    );

    expect(error).toBeInstanceOf(RecordedActivityFailedError);
  });

  it("maps transport rejection to a generic expected failure", async () => {
    vi.stubGlobal("window", {
      recount: {
        recordedActivity: {
          getCaptureStatus: vi
            .fn<() => Promise<never>>()
            .mockRejectedValue(new Error("IPC disconnected")),
        },
      },
    });

    const error = await Effect.runPromise(
      desktopRecordedActivity.getCaptureStatus.pipe(Effect.flip)
    );

    expect(error._tag).toBe("host/RecordedActivityFailedError");
  });
});
