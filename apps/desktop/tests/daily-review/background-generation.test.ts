import { describe, expect, it } from "@effect/vitest";
import type {
  RecordedActivityStatus,
  WorkSuggestionRequest,
} from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import { DateTime, Effect, Layer } from "effect";

import { generateInBackground } from "../../src/main/daily-review/background-generation.ts";
import { BackgroundWorkConditions } from "../../src/main/daily-review/background-work-conditions.ts";
import { DailyReviewStore } from "../../src/main/daily-review/daily-review-store.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

const recording: RecordedActivityStatus = {
  captureEnabled: true,
  capture: { phase: "ready" },
  historyAvailability: "available",
};

/** Runs one background pass at `now` for an Auckland calendar; returns the requested ranges. */
const backgroundPass = (
  now: string,
  status: RecordedActivityStatus,
  isClassifierCrashing = false
) => {
  const requests: Array<WorkSuggestionRequest> = [];

  const generationLayer = Layer.succeed(WorkSuggestionGeneration, {
    generate: (request) =>
      Effect.sync(() => {
        requests.push(request);
      }).pipe(
        Effect.andThen(
          isClassifierCrashing
            ? Effect.die(new Error("The work classifier stopped."))
            : Effect.succeed({
                end: request.end,
                suggestions: [],
                failure: null,
              })
        )
      ),
  });

  return Effect.gen(function* () {
    const dailyReviewStore = yield* DailyReviewStore;

    yield* dailyReviewStore.update((current) => ({
      ...current,
      activeWorkspace: {
        workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
        catalog: { projects: [], activities: [] },
        calendarZone: DateTime.zoneMakeNamedUnsafe("Pacific/Auckland"),
      },
    }));

    yield* generateInBackground(DateTime.makeUnsafe(now));

    return requests.map(({ start, end }) => ({ start, end }));
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        WorkSuggestionHost.layer.pipe(Layer.provide(generationLayer)),
        Layer.mock(Recorder)({ getCaptureStatus: Effect.succeed(status) }),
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
};

// Friday evening in UTC is already Saturday afternoon in Auckland.
const fridayEveningUtc = "2026-10-09T23:30:00Z";

const aucklandSaturday = {
  start: DateTime.makeUnsafe("2026-10-09T11:00:00Z").epochMilliseconds,
  end: DateTime.makeUnsafe("2026-10-10T11:00:00Z").epochMilliseconds,
};

describe("background generation", () => {
  it.effect.each([
    {
      when: "recording",
      status: recording,
      requests: [aucklandSaturday],
    },
    {
      when: "recording is off but history is readable",
      status: {
        ...recording,
        captureEnabled: false,
        capture: { phase: "stopped" },
      } satisfies RecordedActivityStatus,
      requests: [aucklandSaturday],
    },
    {
      when: "history cannot be read",
      status: {
        ...recording,
        historyAvailability: "recordingEngineUnavailable",
      } satisfies RecordedActivityStatus,
      requests: [],
    },
  ])(
    "asks for today in the calendar's zone only while history is readable: $when",
    ({ status, requests }) =>
      Effect.gen(function* () {
        expect(yield* backgroundPass(fridayEveningUtc, status)).toStrictEqual(
          requests
        );
      })
  );

  it.effect("a crashed classifier is logged and the pass still completes", () =>
    Effect.gen(function* () {
      expect(
        yield* backgroundPass(fridayEveningUtc, recording, true)
      ).toStrictEqual([aucklandSaturday]);
    })
  );
});
