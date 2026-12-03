import * as NodePath from "@effect/platform-node/NodePath";
import { describe, expect, it } from "@effect/vitest";
import { CaptureStatus } from "@recount/app-ui/host";
import { Effect, Layer } from "effect";

import { desktopLifecycle } from "../../src/main/lifecycle.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { fakeElectron } from "../harness/electron.ts";
import { makeRecorderHarness } from "../harness/recorder.ts";

const startDesktop = Effect.gen(function* () {
  const harness = yield* makeRecorderHarness({ isCaptureEnabled: true });
  yield* desktopLifecycle.pipe(
    Effect.provide(
      Layer.merge(
        harness.layer,
        MainWindow.layer.pipe(Layer.provide(NodePath.layer))
      )
    ),
    Effect.forkScoped
  );
  yield* harness.awaitStatus({ capture: CaptureStatus.cases.Ready.make({}) });

  return harness;
});

describe("desktop lifecycle", () => {
  it.effect("Cmd+Q closes the dashboard and keeps capture running", () =>
    Effect.gen(function* () {
      const harness = yield* startDesktop;
      yield* fakeElectron.waitFor(() => fakeElectron.window !== undefined);

      fakeElectron.press("CommandOrControl+Q");

      yield* fakeElectron.waitFor(() => fakeElectron.window === undefined);
      expect(fakeElectron.state.quitRequests).toBe(0);
      const log = yield* harness.log;
      expect(log).not.toContain("capture stopped");
    })
  );

  it.effect.each(["activate", "second-instance"] as const)(
    "%s shows the dashboard again after it was closed",
    (event) =>
      Effect.gen(function* () {
        yield* startDesktop;
        yield* fakeElectron.waitFor(() => fakeElectron.window !== undefined);
        fakeElectron.window?.close();

        fakeElectron.app.emit(event);

        yield* fakeElectron.waitFor(() => fakeElectron.window !== undefined);
      })
  );

  it.effect("second-instance restores and focuses the open dashboard", () =>
    Effect.gen(function* () {
      yield* startDesktop;
      yield* fakeElectron.waitFor(
        () => fakeElectron.window?.isVisibleFlag === true
      );
      const dashboard = fakeElectron.window;
      dashboard?.minimize();

      fakeElectron.app.emit("second-instance");

      yield* fakeElectron.waitFor(() => dashboard?.isFocusedFlag === true);
      expect(dashboard?.isMinimizedFlag).toBe(false);
      expect(fakeElectron.window).toBe(dashboard);
    })
  );

  it.effect("a login launch stays in the menu bar", () =>
    Effect.gen(function* () {
      process.argv.push("--opened-at-login");
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          process.argv.pop();
        })
      );

      yield* startDesktop;

      expect(fakeElectron.state.dockShows).toBe(0);
      expect(fakeElectron.window).toBeUndefined();

      // The same launch still opens the dashboard on request, so the checks
      // above would have seen a dashboard opened at startup.
      fakeElectron.app.emit("activate");
      yield* fakeElectron.waitFor(() => fakeElectron.window !== undefined);
      expect(fakeElectron.state.dockShows).toBe(1);
    })
  );
});
