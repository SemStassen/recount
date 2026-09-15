import { assert, describe, it } from "@effect/vitest";
import { ScreenRecordingPermissionRequiredError } from "@recount/interface/platform";
import { Cause, Effect, Exit, Schema } from "effect";
import { afterEach, vi } from "vite-plus/test";

import { screenObservationDesktop } from "./desktop-adapter.ts";
import { ScreenObservationMutationReply } from "./ipc-contract.ts";

const installBridge = (reply: Schema.Json) => {
  vi.stubGlobal("window", {
    recount: {
      screenObservation: {
        getStatus: async () => await Promise.resolve(reply),
        retryCollector: async () => await Promise.resolve(reply),
        setCapturePreference: async () => await Promise.resolve(reply),
        updateAuthorization: async () => await Promise.resolve(reply),
      },
    },
  });
};

const permissionRequiredReply = Schema.encodeSync(
  ScreenObservationMutationReply
)(
  ScreenObservationMutationReply.make({
    ok: false,
    error: new ScreenRecordingPermissionRequiredError(),
  })
);

describe("desktop screen-observation adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a defect when the preload bridge is absent", async () => {
    vi.stubGlobal("window", {});

    const exit = await Effect.runPromiseExit(
      screenObservationDesktop.getStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("treats malformed replies as defects", async () => {
    installBridge({ ok: true, value: { capturePreference: "sometimes" } });

    const exit = await Effect.runPromiseExit(
      screenObservationDesktop.getStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("rejects mutation-only errors in a status reply as contract defects", async () => {
    installBridge(permissionRequiredReply);

    const exit = await Effect.runPromiseExit(
      screenObservationDesktop.getStatus()
    );

    assert.strictEqual(exit._tag, "Failure");

    if (Exit.isFailure(exit)) {
      assert.strictEqual(Cause.hasDies(exit.cause), true);
    }
  });

  it("decodes expected errors from the wire", async () => {
    installBridge(permissionRequiredReply);

    const error = await Effect.runPromise(
      screenObservationDesktop.setCapturePreference("enabled").pipe(Effect.flip)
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
          getStatus: vi
            .fn<() => Promise<never>>()
            .mockRejectedValue(new Error("IPC disconnected")),
        },
      },
    });

    const error = await Effect.runPromise(
      screenObservationDesktop.getStatus().pipe(Effect.flip)
    );

    assert.strictEqual(error._tag, "platform/ScreenObservationFailedError");
  });
});
