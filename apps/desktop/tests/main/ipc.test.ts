import * as NodePath from "@effect/platform-node/NodePath";
import { assert, describe, expect, it } from "@effect/vitest";
import { Context, Deferred, Effect, Fiber, Layer, Result } from "effect";
import type { Schema } from "effect";

import { DailyReviewHost } from "../../src/main/daily-review/daily-review-host.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { desktopIpcLayer } from "../../src/main/register-ipc.ts";
import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { encodedRecordedActivityQuery } from "../fixtures/recorded-activity-query.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";
import { fakeElectron } from "../harness/electron.ts";
import type { FakeBrowserWindow } from "../harness/electron.ts";
import { makeRecorderHarness } from "../harness/recorder.ts";
import type { RecorderHarnessOptions } from "../harness/recorder.ts";

const generationRequest = {
  runId: "run",
  scope: "day",
  workspaceId: "01890a5d-ac96-774b-bcce-b302099a8057",
  start: 0,
  end: 60_000,
  projects: [],
  activities: [],
};

/** Real IPC registration, dashboard window and Recorder, with generation held until cancelled. */
const startIpc = (options: RecorderHarnessOptions = {}) =>
  Effect.gen(function* () {
    const generating = yield* Deferred.make<boolean>();
    let isGenerationCleanedUp = false;

    const harness = yield* makeRecorderHarness(options);

    const workSuggestionGenerationLayer = Layer.succeed(
      WorkSuggestionGeneration,
      {
        generate: () =>
          Deferred.succeed(generating, true).pipe(
            Effect.andThen(Effect.never),
            Effect.ensuring(
              Effect.sync(() => {
                isGenerationCleanedUp = true;
              })
            )
          ),
      }
    );

    const context = yield* Layer.build(
      desktopIpcLayer(fakeElectron.ipcMain).pipe(
        Layer.provideMerge(
          Layer.mergeAll(
            harness.layer,
            MainWindow.layer.pipe(Layer.provide(NodePath.layer)),
            Layer.merge(
              WorkSuggestionHost.layer.pipe(
                Layer.provide(workSuggestionGenerationLayer)
              ),
              DailyReviewHost.layer
            ).pipe(Layer.provide(dailyReviewStorageTempLayer))
          )
        )
      )
    );

    yield* Context.get(context, MainWindow).openOrFocus;
    const dashboard = fakeElectron.window;
    assert.ok(dashboard);

    return {
      harness,
      dashboard,
      generating: Deferred.await(generating),
      isGenerationCleanedUp: () => isGenerationCleanedUp,
      invoke: (channel: string, ...args: ReadonlyArray<Schema.Json>) =>
        Effect.tryPromise(
          async () =>
            await fakeElectron.invoke(
              channel,
              dashboard.webContents.id,
              ...args
            )
        ).pipe(Effect.result),
    };
  });

describe("IPC security", () => {
  it.effect("only the dashboard window reaches a handler", () =>
    Effect.gen(function* () {
      const ipc = yield* startIpc();

      assert.isTrue(
        Result.isSuccess(yield* ipc.invoke("recordedActivity:getCaptureStatus"))
      );

      const outsider = yield* Effect.tryPromise(
        async () =>
          await fakeElectron.invoke("recordedActivity:getCaptureStatus", 999)
      ).pipe(Effect.flip);

      expect(String(outsider.cause)).toContain("main window");
    })
  );

  it.effect("a malformed payload never reaches the Recorder", () =>
    Effect.gen(function* () {
      const ipc = yield* startIpc();

      for (const [channel, payload] of [
        ["recordedActivity:setCaptureEnabled", { enabled: "sometimes" }],
        [
          "recordedActivity:getRecordedActivitySummary",
          { query: { start: 3 } },
        ],
        [
          "recordedActivity:getRecordedActivitySummary",
          { query: { ...encodedRecordedActivityQuery, end: "not-a-date" } },
        ],
      ] as const) {
        assert.isTrue(Result.isFailure(yield* ipc.invoke(channel, payload)));
      }

      expect(yield* ipc.harness.storedPreferences).toBeNull();
      expect(yield* ipc.harness.log).toStrictEqual(["engine opened"]);
    })
  );

  it.effect.each([
    [
      "reloading",
      (dashboard) => {
        dashboard.webContents.loadDocument();
      },
    ],
    [
      "closing",
      (dashboard) => {
        dashboard.close();
      },
    ],
    [
      "crashing",
      (dashboard) => {
        dashboard.webContents.crash();
      },
    ],
  ] satisfies ReadonlyArray<
    readonly [string, (dashboard: FakeBrowserWindow) => void]
  >)(
    "%s the dashboard ends its requests but keeps an accepted capture change",
    ([, endDocument]) =>
      Effect.gen(function* () {
        const saving = yield* Deferred.make<boolean>();
        const release = yield* Deferred.make<boolean>();

        const ipc = yield* startIpc({
          savePreferences: () =>
            Deferred.succeed(saving, true).pipe(
              Effect.andThen(Deferred.await(release))
            ),
        });

        const generating = yield* ipc
          .invoke("workSuggestions:generate", generationRequest)
          .pipe(Effect.forkChild({ startImmediately: true }));

        const enabling = yield* ipc
          .invoke("recordedActivity:setCaptureEnabled", { enabled: true })
          .pipe(Effect.forkChild({ startImmediately: true }));

        yield* ipc.generating;
        yield* Deferred.await(saving);

        endDocument(ipc.dashboard);

        assert.isTrue(Result.isFailure(yield* Fiber.join(generating)));
        expect(ipc.isGenerationCleanedUp()).toBe(true);

        yield* Deferred.succeed(release, true);
        assert.isTrue(Result.isSuccess(yield* Fiber.join(enabling)));
        yield* ipc.harness.awaitStatus({ capture: { phase: "ready" } });
      })
  );
});
