import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { CaptureStatus } from "@recount/app-ui/host";
import {
  ConfigProvider,
  Context,
  Effect,
  Exit,
  Layer,
  Scope,
  Stream,
} from "effect";

import { desktopLayer } from "../../src/main/composition.ts";
import { desktopLifecycle } from "../../src/main/lifecycle.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import { fakeElectron } from "../harness/electron.ts";
import { makeFakeScreenpipe } from "../harness/screenpipe/fake-screenpipe.ts";

describe("desktop startup and quit", () => {
  it.live(
    "quitting leaves no listener, IPC handler, window or engine behind",
    () =>
      Effect.gen(function* () {
        const fake = yield* makeFakeScreenpipe({ isCaptureEnabled: true });
        fakeElectron.state.paths.set("userData", fake.directory);
        fakeElectron.state.paths.set("home", fake.directory);

        const scope = yield* Effect.scope;
        const app = yield* Scope.fork(scope);

        const desktop = yield* Layer.buildWithScope(
          desktopLayer.pipe(
            Layer.provide(fake.spawner.pipe(Layer.provide(NodeServices.layer))),
            Layer.provide(
              ConfigProvider.layer(
                ConfigProvider.fromUnknown({
                  SCREENPIPE_EXECUTABLE: fake.executablePath,
                })
              )
            )
          ),
          app
        );

        yield* desktopLifecycle.pipe(
          Effect.provide(desktop),
          Effect.forkIn(app, { startImmediately: true })
        );
        yield* Context.get(desktop, Recorder).captureStatusChanges.pipe(
          Stream.filter((status) =>
            CaptureStatus.isAnyOf(["Ready"])(status.capture)
          ),
          Stream.runHead
        );
        expect(fakeElectron.state.errorBoxes).toStrictEqual([]);

        yield* Scope.close(app, Exit.void);

        expect(fakeElectron.registrations()).toStrictEqual({
          appListeners: 0,
          powerMonitorListeners: 0,
          ipcHandlers: 0,
          trays: 0,
          windows: 0,
        });
        const isChildRunning = yield* (yield* fake.child).isRunning;
        expect(isChildRunning).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
