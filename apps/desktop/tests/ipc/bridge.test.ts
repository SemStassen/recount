import { describe, expect, it } from "@effect/vitest";
import { RecordedActivityFailedError } from "@recount/app-ui/host";
import { Effect, Result, Schema } from "effect";
import { afterEach, vi } from "vite-plus/test";

import { desktopIpc } from "../../src/ipc/contracts.ts";
import { desktopRecordedActivity } from "../../src/renderer/recorded-activity.ts";
import { fakeElectron } from "../harness/electron.ts";

// Preload runs once per renderer; keep what it exposed before the fake resets.
await import("../../src/preload/main.ts");

const recount = fakeElectron.state.mainWorld.get("recount");

describe("desktop bridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  for (const [description, reply] of [
    ["a reply that is not JSON", () => 1n],
    [
      "a malformed status",
      // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- A deliberately malformed wire reply.
      () => ({ _tag: "Success", success: { captureEnabled: "sometimes" } }),
    ],
    [
      "an expected failure",
      () =>
        Schema.encodeSync(desktopIpc.recordedActivity.getCaptureStatus.reply)(
          Result.fail(new RecordedActivityFailedError())
        ),
    ],
    [
      "a failed handler",
      () => {
        throw new Error("Desktop request failed.");
      },
    ],
  ] as const) {
    it.effect(
      `${description} reaches the dashboard as an expected failure`,
      () =>
        Effect.gen(function* () {
          vi.stubGlobal("window", { recount });
          fakeElectron.ipcMain.handle(
            "recordedActivity:getCaptureStatus",
            reply
          );

          const error = yield* desktopRecordedActivity.getCaptureStatus.pipe(
            Effect.flip
          );

          expect(error).toBeInstanceOf(RecordedActivityFailedError);
        })
    );
  }
});
