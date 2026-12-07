import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";

import {
  checkScreenCaptureAccess,
  requestScreenCaptureAccess,
} from "../../src/main/recorder/screen-capture-access.ts";
import { fakeElectron } from "../harness/electron.ts";

describe("macOS screen capture consent", () => {
  // Consent exists only on macOS. On other platforms, the checks do nothing.
  const onMacOS = Effect.acquireRelease(
    Effect.sync(() => {
      const { platform } = process;
      Object.defineProperty(process, "platform", { value: "darwin" });

      return platform;
    }),
    (platform) =>
      Effect.sync(() => {
        Object.defineProperty(process, "platform", { value: platform });
      })
  );

  it.effect("a background check never asks the user", () =>
    Effect.gen(function* () {
      yield* onMacOS;
      fakeElectron.state.screenAccess = "not-determined";

      const error = yield* checkScreenCaptureAccess.pipe(Effect.flip);

      expect(error.reason).toBe("permissionDenied");
      expect(fakeElectron.state.consentPrompts).toBe(0);
    })
  );

  it.effect("an explicit request asks once and honours the answer", () =>
    Effect.gen(function* () {
      yield* onMacOS;
      fakeElectron.state.screenAccess = "not-determined";
      fakeElectron.state.consentAnswer = "denied";

      const error = yield* requestScreenCaptureAccess.pipe(Effect.flip);

      expect(error.reason).toBe("permissionDenied");
      expect(fakeElectron.state.consentPrompts).toBe(1);
    })
  );
});
