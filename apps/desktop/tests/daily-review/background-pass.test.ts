import { describe, expect, it } from "@effect/vitest";
import { CaptureStatus } from "@recount/app-ui/host";
import type {
  RecordedActivityStatus,
  WorkSuggestionRequest,
} from "@recount/app-ui/host";
import { WorkspaceId } from "@recount/kernel";
import { DateTime, Effect, Layer } from "effect";

import { generateInBackground } from "../../src/main/daily-review/background-pass.ts";
import { BackgroundWorkConditions } from "../../src/main/daily-review/background-work-conditions.ts";
import { DailyReviewStore } from "../../src/main/daily-review/daily-review-store.ts";
import { MainWindow } from "../../src/main/main-window.ts";
import { Recorder } from "../../src/main/recorder/recorder.ts";
import { WorkSuggestionGeneration } from "../../src/main/work-suggestions/ports.ts";
import { WorkSuggestionHost } from "../../src/main/work-suggestions/work-suggestion-host.ts";
import { dailyReviewStorageTempLayer } from "../harness/daily-review-storage.ts";

const recording: RecordedActivityStatus = {
  isCaptureEnabled: true,
  capture: CaptureStatus.cases.Ready.make({}),
  historyAvailability: "available",
};

/**
 * Runs a background pass at each time in `passes`, for an Auckland calendar. Returns the requested
 * ranges. Generation ends at the time of the pass, because recorded work ends there.
 */
const backgroundPasses = (
  passes: ReadonlyArray<string>,
  status: RecordedActivityStatus,
  isClassifierCrashing = false
) => {
  const requests: Array<WorkSuggestionRequest> = [];
  let now = DateTime.makeUnsafe(0);

  const generationLayer = Layer.succeed(WorkSuggestionGeneration, {
    generate: (request) =>
      Effect.sync(() => {
        requests.push(request);
      }).pipe(
        Effect.andThen(
          isClassifierCrashing
            ? Effect.die(new Error("The work classifier stopped."))
            : Effect.succeed({
                end: DateTime.min(request.period.end, now),
                suggestions: [],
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

    for (const pass of passes) {
      now = DateTime.makeUnsafe(pass);
      yield* generateInBackground(now);
    }

    return requests.map(({ period }) => ({
      start: period.start.epochMilliseconds,
      end: period.end.epochMilliseconds,
    }));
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

describe("background pass", () => {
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
        isCaptureEnabled: false,
        capture: CaptureStatus.cases.Stopped.make({}),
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
        const passes = yield* backgroundPasses([fridayEveningUtc], status);

        expect(passes).toStrictEqual(requests);
      })
  );

  it.effect("a crashed classifier is logged and the pass still completes", () =>
    Effect.gen(function* () {
      const passes = yield* backgroundPasses(
        [fridayEveningUtc],
        recording,
        true
      );

      expect(passes).toStrictEqual([aucklandSaturday]);
    })
  );

  it.effect(
    "finishes the last day a pass left unfinished, after the weekend",
    () =>
      Effect.gen(function* () {
        const fridayDay = {
          start: DateTime.makeUnsafe("2026-10-08T11:00:00Z").epochMilliseconds,
          end: DateTime.makeUnsafe("2026-10-09T11:00:00Z").epochMilliseconds,
        };

        const mondayDay = {
          start: DateTime.makeUnsafe("2026-10-11T11:00:00Z").epochMilliseconds,
          end: DateTime.makeUnsafe("2026-10-12T11:00:00Z").epochMilliseconds,
        };

        // 17:45 on Friday and 09:00 on Monday in Auckland.
        const fridayLastPass = "2026-10-09T04:45:00Z";

        const passes = yield* backgroundPasses(
          [fridayLastPass, "2026-10-11T20:00:00Z"],
          recording
        );

        expect(passes).toStrictEqual([
          fridayDay,
          {
            start:
              DateTime.makeUnsafe(fridayLastPass).epochMilliseconds - 60_000,
            end: fridayDay.end,
          },
          mondayDay,
        ]);
      })
  );
});
