import { describe, expect, it, afterEach, vi } from "@effect/vitest";
import { WorkSuggestionError } from "@recount/app-ui/host";
import { Effect, Exit } from "effect";

import { desktopIpc } from "../../src/ipc/contracts.ts";
import { desktopRecordedActivity } from "../../src/renderer/recorded-activity.ts";
import { desktopWorkSuggestions } from "../../src/renderer/work-suggestions.ts";
import { fakeElectron } from "../harness/electron.ts";

// Preload runs once per renderer; keep what it exposed before the fake resets.
await import("../../src/preload/main.ts");

const recount = fakeElectron.state.mainWorld.get("recount");

/**
 * Replies that break the contract or never arrive. These are bugs, so the dashboard sees a defect.
 */
const brokenReplies = [
  ["a reply that is not JSON", () => 1n],
  [
    "a malformed status",
    // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-construction -- A deliberately malformed wire reply.
    () => ({ _tag: "Success", success: { isCaptureEnabled: "sometimes" } }),
  ],
  [
    "a failed handler",
    () => {
      throw new Error("Desktop request failed.");
    },
  ],
] as const;

describe("desktop bridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.effect("an expected failure reaches the dashboard as that error", () =>
    Effect.gen(function* () {
      vi.stubGlobal("window", { recount });
      const { getProgress } = desktopIpc.workSuggestions;

      const reply = yield* getProgress.handle(() =>
        Effect.fail(new WorkSuggestionError({ reason: "cancelled" }))
      )(...(yield* getProgress.encodeArgs({ runId: "run" })));

      fakeElectron.ipcMain.handle(getProgress.channel, () => reply);

      const error = yield* desktopWorkSuggestions
        .getProgress("run")
        .pipe(Effect.flip);

      expect(error).toStrictEqual(
        new WorkSuggestionError({ reason: "cancelled" })
      );
    })
  );

  it.effect.each(brokenReplies)(
    "%s reaches the dashboard as a defect",
    ([, reply]) =>
      Effect.gen(function* () {
        vi.stubGlobal("window", { recount });
        fakeElectron.ipcMain.handle(
          "recorded-activity/get-capture-status",
          reply
        );

        const exit = yield* Effect.exit(
          desktopRecordedActivity.getCaptureStatus
        );

        expect(Exit.hasDies(exit)).toBe(true);
      })
  );

  it("refuses a channel that no contract declares", async () => {
    await expect(
      // @ts-expect-error -- A compromised renderer is untyped, so the preload checks the channel itself.
      recount?.invoke("shell/open-external")
    ).rejects.toThrow("Unknown desktop channel");
  });
});
