import { assert, describe, it } from "@effect/vitest";
import { ScreenRecordingPermissionRequiredError } from "@recount/interface/platform";
import { Cause, Effect, Exit, Result, Schema } from "effect";
import { afterEach, vi } from "vite-plus/test";

import { screenObservationIpc } from "../bridge/screen-observation-ipc.ts";
import { desktopScreenObservation } from "./screen-observation.ts";

const installBridge = (reply: Schema.Json) => {
  vi.stubGlobal("window", {
    recount: {
      screenObservation: {
        getCaptureStatus: async () => await Promise.resolve(reply),
        retryScreenpipeStartup: async () => await Promise.resolve(reply),
        setCapturePreference: async () => await Promise.resolve(reply),
      },
    },
  });
};

const permissionRequiredReply = Schema.encodeSync(
  screenObservationIpc.retryScreenpipeStartup.reply
)(Result.fail(new ScreenRecordingPermissionRequiredError()));

describe("desktop screen-observation adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a defect when the preload bridge is absent", async () => {
    vi.stubGlobal("window", {});

    const exit = await Effect.runPromiseExit(
      desktopScreenObservation.getCaptureStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("treats malformed replies as defects", async () => {
    installBridge({
      // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- Deliberately malformed wire payload tests runtime validation.
      _tag: "Success",
      success: { capturePreference: "sometimes" },
    });

    const exit = await Effect.runPromiseExit(
      desktopScreenObservation.getCaptureStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("rejects mutation-only errors in a status reply as contract defects", async () => {
    installBridge(permissionRequiredReply);

    const exit = await Effect.runPromiseExit(
      desktopScreenObservation.getCaptureStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("decodes expected errors from the wire", async () => {
    installBridge(permissionRequiredReply);

    const error = await Effect.runPromise(
      desktopScreenObservation.setCapturePreference("enabled").pipe(Effect.flip)
    );

    assert.strictEqual(
      error._tag,
      "platform/ScreenRecordingPermissionRequiredError"
    );
  });

  it("maps transport rejection to a generic expected failure", async () => {
    vi.stubGlobal("window", {
      recount: {
        screenObservation: {
          getCaptureStatus: vi
            .fn<() => Promise<never>>()
            .mockRejectedValue(new Error("IPC disconnected")),
        },
      },
    });

    const error = await Effect.runPromise(
      desktopScreenObservation.getCaptureStatus().pipe(Effect.flip)
    );

    assert.strictEqual(error._tag, "platform/ScreenObservationFailedError");
  });
});
