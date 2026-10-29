import * as NodePath from "@effect/platform-node/NodePath";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";

import { MainWindow } from "../../src/main/main-window.ts";
import { trayLayer } from "../../src/main/tray.ts";
import { Updater } from "../../src/main/updater.ts";
import { fakeElectron } from "../harness/electron.ts";
import { makeRecorderHarness } from "../harness/recorder.ts";

const awaitToolTip = (status: string) =>
  fakeElectron.waitFor(
    () => fakeElectron.tray?.toolTip === `Recount — ${status}`
  );

describe("menu bar item", () => {
  it.effect("the tray follows every capture status change", () =>
    Effect.gen(function* () {
      const harness = yield* makeRecorderHarness({ recoveryAttempts: 0 });
      yield* Layer.build(
        trayLayer.pipe(
          Layer.provide(harness.layer),
          Layer.provide(Updater.layer),
          Layer.provide(MainWindow.layer.pipe(Layer.provide(NodePath.layer)))
        )
      );
      yield* awaitToolTip("Screen capture disabled");

      fakeElectron.tray?.contextMenu?.click("Enable Screen Capture");
      yield* awaitToolTip("Screen capture ready");

      yield* harness.failCapture();
      yield* awaitToolTip("Screen capture failed");
      expect(fakeElectron.tray?.contextMenu?.labels()).toContain(
        "Disable Screen Capture"
      );
    })
  );
});
