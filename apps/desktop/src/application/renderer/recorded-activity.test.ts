import { assert, describe, it } from "@effect/vitest";
import {
  RecordedActivityFailedError,
  ScreenRecordingPermissionRequiredError,
} from "@recount/interface/platform";
import { Cause, Effect, Exit, Result, Schema } from "effect";
import { afterEach, vi } from "vite-plus/test";

import { applicationIpc } from "../bridge/application-bridge.ts";
import { applicationRecordedActivity } from "./recorded-activity.ts";

const { recordedActivity: recordedActivityIpc } = applicationIpc;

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

const permissionRequiredReply = Schema.encodeSync(
  recordedActivityIpc.retryCapture.reply
)(Result.fail(new ScreenRecordingPermissionRequiredError()));

describe("application recorded-activity adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a defect when the preload bridge is absent", async () => {
    vi.stubGlobal("window", {});

    const exit = await Effect.runPromiseExit(
      applicationRecordedActivity.getCaptureStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("maps malformed replies to an expected failure", async () => {
    installBridge({
      // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- Deliberately malformed wire payload tests runtime validation.
      _tag: "Success",
      success: { captureEnabled: "sometimes" },
    });

    const error = await Effect.runPromise(
      applicationRecordedActivity.getCaptureStatus().pipe(Effect.flip)
    );

    assert.instanceOf(error, RecordedActivityFailedError);
  });

  it("maps mutation-only errors in a status reply to an expected failure", async () => {
    installBridge(permissionRequiredReply);

    const error = await Effect.runPromise(
      applicationRecordedActivity.getCaptureStatus().pipe(Effect.flip)
    );

    assert.instanceOf(error, RecordedActivityFailedError);
  });

  it("decodes expected errors from the wire", async () => {
    installBridge(permissionRequiredReply);

    const error = await Effect.runPromise(
      applicationRecordedActivity.setCaptureEnabled(true).pipe(Effect.flip)
    );

    assert.strictEqual(
      error._tag,
      "platform/ScreenRecordingPermissionRequiredError"
    );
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
      applicationRecordedActivity.getCaptureStatus().pipe(Effect.flip)
    );

    assert.strictEqual(error._tag, "platform/RecordedActivityFailedError");
  });
});
