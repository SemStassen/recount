import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { RecordedActivitySummary } from "@recount/app-ui/host";
import {
  ConfigProvider,
  Context,
  DateTime,
  Duration,
  Effect,
  FileSystem,
  Layer,
  Path,
  Schedule,
  Schema,
} from "effect";
import { FetchHttpClient } from "effect/http";

import { Recorder } from "../../src/main/recorder/recorder.ts";
import { screenpipeRecorderLayer } from "./fixtures/screenpipe-recorder.ts";

// oxlint-disable-next-line recount/no-direct-env -- The native smoke test is explicitly opted into through the test runner's environment.
describe.skipIf(process.env.RUN_SCREENPIPE_SMOKE !== "1")(
  "real Screenpipe smoke",
  () => {
    it.live(
      "collects local activity and keeps history readable while capture is disabled",
      () =>
        Effect.gen(function* () {
          const fileSystem = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;

          const desktopDirectory = yield* path.fromFileUrl(
            new URL("../..", import.meta.url)
          );

          const executablePath = path.join(
            desktopDirectory,
            "resources",
            "screenpipe",
            process.platform,
            process.platform === "win32" ? "screenpipe.exe" : "screenpipe"
          );

          const dataDirectory = yield* fileSystem.makeTempDirectoryScoped({
            prefix: "recount-screenpipe-smoke-",
          });

          yield* fileSystem.writeFileString(
            path.join(dataDirectory, "recorder-preferences.json"),
            JSON.stringify({
              captureEnabled: true,
            })
          );

          const recorder = yield* Layer.build(screenpipeRecorderLayer).pipe(
            Effect.map(Context.get(Recorder)),
            Effect.provide(
              ConfigProvider.layer(
                ConfigProvider.fromUnknown({
                  RECOUNT_DESKTOP_DATA_DIR: dataDirectory,
                  SCREENPIPE_EXECUTABLE: executablePath,
                })
              )
            )
          );

          yield* Effect.forkScoped(recorder.run);

          const waitForCaptureReady = Effect.fn("desktop/waitForCaptureReady")(
            () =>
              recorder.getCaptureStatus.pipe(
                Effect.repeat({
                  schedule: Schedule.spaced("250 millis"),
                  until: (status) => status.capture.phase === "ready",
                }),
                Effect.timeout("45 seconds")
              )
          );

          expect(yield* waitForCaptureReady()).toMatchObject({
            capture: { phase: "ready" },
          });
          yield* Effect.sleep("5 seconds");
          const now = yield* DateTime.now;

          const activityQuery = {
            start: DateTime.subtractDuration(now, Duration.minutes(1)),
            end: now,
          };

          const activity =
            yield* recorder.getRecordedActivitySummary(activityQuery);

          const decodedActivity = yield* Schema.decodeEffect(
            RecordedActivitySummary
          )(activity);

          expect(
            decodedActivity.apps.length,
            "Expected Screenpipe to observe at least one application."
          ).toBeGreaterThan(0);

          const disabled = yield* recorder.setCaptureEnabled(false);

          expect(disabled).toMatchObject({
            captureEnabled: false,
            capture: { phase: "stopped" },
            historyAvailability: "available",
          });

          yield* Effect.sleep("1 second");

          const retainedActivity =
            yield* recorder.getRecordedActivitySummary(activityQuery);

          // In-flight writes may finish after stop, so the count may grow.
          expect(retainedActivity.frameCount).toBeGreaterThanOrEqual(
            decodedActivity.frameCount
          );
          const disabledIntervalStart = yield* DateTime.now;
          yield* Effect.sleep("2 seconds");
          const disabledIntervalEnd = yield* DateTime.now;

          const disabledActivity = yield* recorder.getRecordedActivitySummary({
            start: disabledIntervalStart,
            end: disabledIntervalEnd,
          });

          const decodedDisabledActivity = yield* Schema.decodeEffect(
            RecordedActivitySummary
          )(disabledActivity);

          expect(
            decodedDisabledActivity.apps,
            "Expected no activity to be recorded during the disabled interval."
          ).toHaveLength(0);
          expect(decodedDisabledActivity.frameCount).toBe(0);

          const resumeRequestedAt = yield* DateTime.now;
          yield* recorder.setCaptureEnabled(true);
          expect(yield* waitForCaptureReady()).toMatchObject({
            capture: { phase: "ready" },
          });

          // Startup can record its first frame before readiness is observed.
          // Starting this interval after ready would measure the next distinct
          // frame instead, which deduplication may defer until the idle capture.
          const resumedActivity = yield* Effect.gen(function* () {
            return yield* recorder.getRecordedActivitySummary({
              start: resumeRequestedAt,
              end: yield* DateTime.now,
            });
          }).pipe(
            Effect.repeat({
              schedule: Schedule.spaced("250 millis"),
              until: (summary) => summary.frameCount > 0,
            }),
            Effect.timeout("45 seconds")
          );

          expect(resumedActivity.frameCount).toBeGreaterThan(0);
        }).pipe(
          Effect.scoped,
          Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))
        ),
      120_000
    );
  }
);
