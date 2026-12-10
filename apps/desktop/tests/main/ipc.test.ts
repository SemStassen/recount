import * as NodePath from "@effect/platform-node/NodePath";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, expect, it } from "@effect/vitest";
import { CaptureStatus } from "@recount/app-ui/host";
import {
  Context,
  Deferred,
  Effect,
  Fiber,
  FileSystem,
  Layer,
  Result,
} from "effect";
import type { Schema } from "effect";

import { AgentActivityService } from "../../src/main/agent-activity/agent-activity-service.ts";
import { AgentActivityStore } from "../../src/main/agent-activity/agent-activity-store.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { desktopIpcLayer } from "../../src/main/register-ipc.ts";
import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { encodedRecordedActivityRange } from "../fixtures/recorded-activity-range.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";
import { fakeElectron } from "../harness/electron.ts";
import type { FakeBrowserWindow } from "../harness/electron.ts";
import { makeRecorderHarness } from "../harness/recorder.ts";
import type { RecorderHarnessOptions } from "../harness/recorder.ts";

const generationRequest = {
  runId: "run",
  scope: "day",
  workspaceId: "01890a5d-ac96-774b-bcce-b302099a8057",
  range: { start: "1970-01-01T00:00:00.000Z", end: "1970-01-01T00:01:00.000Z" },
  projects: [],
  activities: [],
};

/** Real IPC registration, dashboard window and Recorder, with generation held until cancelled. */
const startIpc = Effect.fnUntraced(function* (
  options: RecorderHarnessOptions = {}
) {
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

  const agentActivityTempLayer = Layer.unwrap(
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const directory = yield* fileSystem.makeTempDirectoryScoped();

      return AgentActivityService.layer({
        claudeProjectsDirectory: `${directory}/claude`,
        codexSessionsDirectory: `${directory}/codex`,
      }).pipe(Layer.provide(AgentActivityStore.layer(directory)));
    })
  ).pipe(Layer.provide(NodeServices.layer));

  const context = yield* Layer.build(
    desktopIpcLayer(fakeElectron.ipcMain).pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          harness.layer,
          MainWindow.layer.pipe(Layer.provide(NodePath.layer)),
          agentActivityTempLayer,
          WorkSuggestionHost.layer.pipe(
            Layer.provide(workSuggestionGenerationLayer),
            Layer.provideMerge(dailyReviewStorageTempLayer)
          )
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
          await fakeElectron.invoke(channel, dashboard.webContents.id, ...args)
      ).pipe(Effect.result),
  };
});

describe("IPC security", () => {
  it.effect("only the dashboard window reaches a handler", () =>
    Effect.gen(function* () {
      const ipc = yield* startIpc();

      const captureStatus = yield* ipc.invoke(
        "recorded-activity/get-capture-status"
      );

      assert.isTrue(Result.isSuccess(captureStatus));

      const outsider = yield* Effect.tryPromise(
        async () =>
          await fakeElectron.invoke("recorded-activity/get-capture-status", 999)
      ).pipe(Effect.flip);

      expect(String(outsider.cause)).toContain("main window");
    })
  );

  it.effect("a malformed payload never reaches the Recorder", () =>
    Effect.gen(function* () {
      const ipc = yield* startIpc();

      for (const [channel, payload] of [
        ["recorded-activity/set-capture-enabled", { enabled: "sometimes" }],
        [
          "recorded-activity/get-summary",
          { range: { ...encodedRecordedActivityRange, start: 3 } },
        ],
        [
          "recorded-activity/get-summary",
          { range: { ...encodedRecordedActivityRange, end: "not-a-date" } },
        ],
      ] as const) {
        const response = yield* ipc.invoke(channel, payload);
        assert.isTrue(Result.isFailure(response));
      }

      const storedPreferences = yield* ipc.harness.storedPreferences;
      expect(storedPreferences).toBeNull();
      const log = yield* ipc.harness.log;
      expect(log).toStrictEqual(["engine opened"]);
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
          .invoke("work-suggestions/generate", generationRequest)
          .pipe(Effect.forkChild({ startImmediately: true }));

        const enabling = yield* ipc
          .invoke("recorded-activity/set-capture-enabled", { enabled: true })
          .pipe(Effect.forkChild({ startImmediately: true }));

        yield* ipc.generating;
        yield* Deferred.await(saving);

        endDocument(ipc.dashboard);

        const generatingResult = yield* Fiber.join(generating);
        assert.isTrue(Result.isFailure(generatingResult));
        expect(ipc.isGenerationCleanedUp()).toBe(true);

        yield* Deferred.succeed(release, true);
        const enablingResult = yield* Fiber.join(enabling);
        assert.isTrue(Result.isSuccess(enablingResult));
        yield* ipc.harness.awaitStatus({
          capture: CaptureStatus.cases.Ready.make({}),
        });
      })
  );
});
