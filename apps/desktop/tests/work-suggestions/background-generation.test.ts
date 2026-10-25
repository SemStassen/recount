import { describe, expect, it } from "@effect/vitest";
import type { WorkSuggestionRequest } from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import { DateTime, Effect, Layer } from "effect";

import { DailyReviewPreferenceStore } from "../../src/main/daily-review/daily-review-preferences.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import {
  BackgroundWorkConditions,
  generateInBackground,
} from "../../src/main/work-suggestions/background-generation.ts";
import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

describe("background generation", () => {
  it.effect("finds today in the calendar's zone, not the Mac's", () => {
    const requests: Array<WorkSuggestionRequest> = [];

    const generationLayer = Layer.succeed(WorkSuggestionGeneration, {
      generate: (request) =>
        Effect.sync(() => {
          requests.push(request);

          return {
            runId: request.runId,
            start: request.start,
            end: request.end,
            suggestions: [],
            observationCount: 0,
            failure: null,
          };
        }),
    });

    return Effect.gen(function* () {
      yield* (yield* DailyReviewPreferenceStore).update((current) => ({
        ...current,
        activeWorkspace: {
          workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
          catalog: { projects: [], activities: [] },
          calendarZone: DateTime.zoneMakeNamedUnsafe("Pacific/Auckland"),
        },
      }));

      // Friday evening in UTC is already Saturday afternoon in Auckland.
      yield* generateInBackground(DateTime.makeUnsafe("2026-10-09T23:30:00Z"));

      expect(requests.map(({ start, end }) => ({ start, end }))).toStrictEqual([
        {
          start: DateTime.makeUnsafe("2026-10-09T11:00:00Z").epochMilliseconds,
          end: DateTime.makeUnsafe("2026-10-10T11:00:00Z").epochMilliseconds,
        },
      ]);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          WorkSuggestionHost.layer.pipe(Layer.provide(generationLayer)),
          Layer.mock(Recorder)({
            getCaptureStatus: Effect.succeed({
              captureEnabled: true,
              capture: { phase: "ready" },
              historyAvailability: "available",
            }),
          }),
          Layer.mock(MainWindow)({
            isTrustedSender: () => false,
            signal: () => {},
          }),
          Layer.succeed(BackgroundWorkConditions, {
            allowsWork: Effect.succeed(true),
          })
        ).pipe(Layer.provideMerge(dailyReviewStorageTempLayer))
      )
    );
  });
});
