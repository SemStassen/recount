import { describe, expect, it } from "@effect/vitest";
import { WorkSuggestionError } from "@recount/app-ui/host";
import { ActivityId, ProjectId } from "@recount/kernel";
import { Context, Effect, Fiber, Deferred, Schema, Layer } from "effect";

import { applicationIpc } from "../../src/application/bridge/application-bridge.ts";
import { createWorkSuggestionIpcHandlers } from "../../src/application/main/ipc-handlers.ts";
import { WorkSuggestionGeneration } from "../../src/application/main/work-suggestions/ports.ts";
import { generateWorkSuggestions } from "../../src/application/main/work-suggestions/work-suggestion-generation.ts";
import { WorkSuggestionHost } from "../../src/application/main/work-suggestions/work-suggestion-host.ts";
import { compactEvidence } from "../../src/application/main/work-suggestions/work-suggestion-preparation.ts";

const recountProjectId = ProjectId.make("00000000-0000-7000-8000-000000000101");

const developmentActivityId = ActivityId.make(
  "00000000-0000-7000-8000-000000000201"
);

const start = Date.parse("2026-10-02T08:00:00Z");

const request = {
  runId: "run-1",
  start,
  end: start + 86_400_000,
  projects: [{ id: recountProjectId, name: "Recount" }],
  activities: [{ id: developmentActivityId, name: "Development" }],
};

const observation = (
  minute: number,
  app = "Editor",
  focused: boolean | null = true
) => ({
  id: String(minute),
  timestamp: start + minute * 60_000,
  app,
  window: "Recount",
  url: null,
  text: "Recount source code",
  display: "display-1",
  focused,
});

function generate(
  observations: ReadonlyArray<ReturnType<typeof observation>>,
  classify: Parameters<typeof generateWorkSuggestions>[1]["classify"] = (
    candidate
  ) =>
    Effect.succeed({
      candidateId: candidate.id,
      projectId: recountProjectId,
      activityId: developmentActivityId,
    }),
  scope = request
) {
  return generateWorkSuggestions(scope, {
    readEvidence: () =>
      Effect.succeed({ start: scope.start, end: scope.end, observations }),
    classify,
    reportProgress: () => {},
  });
}

describe("local interval to suggestions", () => {
  it("keeps recurring evidence in chronological first-occurrence order", () => {
    const evidence = ["A", "B", "C", "A"].map((text, minute) => ({
      ...observation(minute),
      text,
    }));

    const compacted = Schema.decodeSync(
      Schema.fromJsonString(
        Schema.Struct({ samples: Schema.Array(Schema.Array(Schema.Unknown)) })
      )
    )(
      compactEvidence({
        id: "candidate-1",
        start,
        end: start + 3 * 60_000,
        evidence,
      })
    );

    expect(
      compacted.samples.map((sample: ReadonlyArray<unknown>) => sample[0])
    ).toStrictEqual([0, 60, 120]);
  });

  it.effect(
    "merges matching suggestions separated by a brief ambiguous observation",
    () =>
      Effect.gen(function* () {
        const result = yield* generate([
          ...Array.from({ length: 7 }, (_, minute) => observation(minute)),
          observation(6.25),
          {
            ...observation(6.25, "Browser"),
            id: "competing",
            display: "display-2",
          },
          ...Array.from({ length: 15 }, (_, minute) =>
            observation(minute + 6.5)
          ),
        ]);

        expect(result.suggestions.map((s) => [s.start, s.end])).toStrictEqual([
          [start, start + 20.5 * 60_000],
        ]);
      })
  );

  it.effect(
    "merges a four-minute chunk followed by a matching five-minute chunk across a context switch",
    () =>
      Effect.gen(function* () {
        const result = yield* generate(
          Array.from({ length: 11 }, (_, minute) =>
            observation(minute, minute < 5 ? "Editor" : "Browser")
          )
        );

        expect(result.suggestions.map((s) => [s.start, s.end])).toStrictEqual([
          [start, start + 10 * 60_000],
        ]);
      })
  );

  it.effect("keeps different unassigned work contexts separate", () =>
    Effect.gen(function* () {
      const result = yield* generate(
        Array.from({ length: 60 }, (_, minute) =>
          observation(minute, minute < 30 ? "Editor" : "Browser")
        ),
        (candidate) =>
          Effect.succeed({
            candidateId: candidate.id,
            projectId: null,
            activityId: null,
          })
      );

      expect(result.suggestions.map((s) => [s.start, s.end])).toStrictEqual([
        [start, start + 29 * 60_000],
        [start + 30 * 60_000, start + 59 * 60_000],
      ]);
    })
  );

  it.effect(
    "combines five consecutive chunks of the same work, including unassigned work and background observations",
    () =>
      Effect.gen(function* () {
        for (const projectId of [recountProjectId, null]) {
          const observations = Array.from({ length: 150 }, (_, minute) =>
            observation(minute)
          );

          const result = yield* generate(
            [...observations, observation(29.5, "Build", false)],
            (candidate) =>
              Effect.succeed({
                candidateId: candidate.id,
                projectId,
                activityId: null,
              })
          );

          expect(result.suggestions.map((s) => [s.start, s.end])).toStrictEqual(
            [[start, start + 149 * 60_000]]
          );
          expect(result.suggestions[0]?.evidence).toHaveLength(150);
        }
      })
  );

  it.effect(
    "omits chunks shorter than ten minutes and reports them as gaps",
    () =>
      Effect.gen(function* () {
        const result = yield* generate(
          [...Array.from({ length: 10 }, (_, minute) => minute), 9.99].map(
            (minute) => observation(minute)
          ),
          (candidate) =>
            Effect.succeed({
              candidateId: candidate.id,
              projectId: recountProjectId,
              activityId: null,
            })
        );

        expect(result.suggestions).toHaveLength(0);
        expect(result.gaps).toStrictEqual([
          { start: request.start, end: request.end },
        ]);
      })
  );

  it.effect(
    "cancels through the host IPC contract and waits for local generation cleanup",
    () =>
      Effect.gen(function* () {
        const entered = yield* Deferred.make<boolean>();
        let hasCleanedUp = false;

        const hostContext = yield* Layer.build(
          WorkSuggestionHost.layer.pipe(
            Layer.provide(
              Layer.succeed(WorkSuggestionGeneration, {
                generate: (scope, progress) =>
                  generateWorkSuggestions(scope, {
                    readEvidence: () =>
                      Effect.succeed({
                        start: scope.start,
                        end: scope.end,
                        observations: [observation(0), observation(1)],
                      }),
                    classify: () =>
                      Deferred.succeed(entered, true).pipe(
                        Effect.andThen(Effect.never),
                        Effect.ensuring(
                          Effect.sync(() => {
                            hasCleanedUp = true;
                          })
                        )
                      ),
                    reportProgress: progress,
                  }),
              })
            )
          )
        );

        const host = Context.get(hostContext, WorkSuggestionHost);

        const handlers = createWorkSuggestionIpcHandlers(host);

        const response = yield* handlers["workSuggestions:generate"]
          .handle(request)
          .pipe(Effect.forkChild);

        yield* Deferred.await(entered);
        const progress = yield* host.progress(request.runId);
        expect(progress.phase).toBe("classifying");
        yield* handlers["workSuggestions:cancel"].handle({
          runId: request.runId,
        });

        const error = yield* Fiber.join(response).pipe(
          Effect.flatMap((raw) =>
            applicationIpc.workSuggestions.generate.decode(raw)
          ),
          Effect.flip
        );

        expect(error).toStrictEqual(
          new WorkSuggestionError({ reason: "cancelled" })
        );
        expect(hasCleanedUp).toBe(true);
      })
  );
  it.effect(
    "leaves competing focused contexts unassigned at the same instant or across displays within capture skew",
    () =>
      Effect.gen(function* () {
        for (const skew of [0, 600]) {
          const result = yield* generate(
            [
              observation(0),
              {
                ...observation(0, "Browser"),
                id: "other-0",
                display: skew === 0 ? "display-1" : "display-2",
                timestamp: start + skew,
              },
              observation(1),
              {
                ...observation(1, "Browser"),
                id: "other-1",
                display: skew === 0 ? "display-1" : "display-2",
                timestamp: start + 60_000 + skew,
              },
            ],
            () =>
              Effect.die(
                new Error(
                  "Conflicting focused contexts must not reach inference"
                )
              )
          );

          expect(result.suggestions).toHaveLength(0);
          expect(result.gaps).toStrictEqual([
            { start: request.start, end: request.end },
          ]);
        }
      })
  );
  it.effect(
    "preserves explicit classifier budget errors instead of interpreting them as empty output",
    () =>
      Effect.gen(function* () {
        const error = yield* generate([observation(0), observation(1)], () =>
          Effect.fail(new WorkSuggestionError({ reason: "limitExceeded" }))
        ).pipe(Effect.flip);

        expect(error.reason).toBe("limitExceeded");
      })
  );
  it.effect(
    "merges matching supported adjacent results, without crossing substantial gaps",
    () =>
      Effect.gen(function* () {
        const result = yield* generate(
          [
            observation(0),
            observation(1),
            observation(2),
            ...Array.from({ length: 8 }, (_, minute) =>
              observation(minute + 3, "Browser")
            ),
            ...Array.from({ length: 11 }, (_, minute) =>
              observation(minute + 30)
            ),
          ],
          (candidate) =>
            Effect.succeed({
              candidateId: candidate.id,
              projectId: recountProjectId,
              activityId: null,
            })
        );

        expect(result.suggestions.map((s) => [s.start, s.end])).toStrictEqual([
          [start, start + 10 * 60_000],
          [start + 30 * 60_000, start + 40 * 60_000],
        ]);
        expect(result.suggestions[0]?.evidence.map((e) => e.id)).toStrictEqual(
          Array.from({ length: 11 }, (_, minute) => String(minute))
        );
      })
  );
  it.effect(
    "absorbs brief switches but separates sustained context changes and ignores background displays",
    () =>
      Effect.gen(function* () {
        const result = yield* generate(
          [
            observation(0),
            observation(1, "Chat"),
            observation(2),
            observation(3),
            { ...observation(3, "Build", false), id: "background" },
            ...Array.from({ length: 7 }, (_, minute) =>
              observation(minute + 4)
            ),
            ...Array.from({ length: 11 }, (_, minute) =>
              observation(minute + 11, "Browser")
            ),
            observation(22, "Editor", null),
          ],
          (candidate) =>
            Effect.succeed({
              candidateId: candidate.id,
              projectId:
                candidate.evidence[0]?.app === "Browser"
                  ? null
                  : recountProjectId,
              activityId: developmentActivityId,
            })
        );

        expect(result.suggestions.map((s) => [s.start, s.end])).toStrictEqual([
          [start, start + 10 * 60_000],
          [start + 11 * 60_000, start + 21 * 60_000],
        ]);
        expect(
          result.suggestions.some((s) =>
            s.evidence.some((e) => e.id === "background" || e.id === "22")
          )
        ).toBe(false);
      })
  );
  it.effect(
    "rejects foreign classifications, wrong references, and malformed model output",
    () =>
      Effect.gen(function* () {
        for (const output of [
          { candidateId: "0", projectId: "foreign", activityId: null },
          { candidateId: "missing", projectId: null, activityId: null },
          { candidateId: "0", projectId: null, activityId: "foreign" },
          { candidateId: "0" },
        ]) {
          const error = yield* generate([observation(0), observation(1)], () =>
            Effect.succeed(output)
          ).pipe(Effect.flip);

          expect(error.reason).toBe("invalidResult");
        }
      })
  );
  it.effect(
    "bounds multi-day work to observed continuity and leaves unobserved gaps unassigned",
    () =>
      Effect.gen(function* () {
        const classified: Array<string> = [];
        const intervalRequest = { ...request, end: start + 3 * 86_400_000 };

        const result = yield* generate(
          [
            observation(2881),
            ...Array.from({ length: 11 }, (_, minute) => observation(minute)),
            observation(2880),
            ...Array.from({ length: 9 }, (_, minute) =>
              observation(minute + 2882)
            ),
          ],
          (candidate) => {
            classified.push(candidate.id);

            return Effect.succeed({
              candidateId: candidate.id,
              projectId: recountProjectId,
              activityId: null,
            });
          },
          intervalRequest
        );

        expect(
          result.suggestions.map((s) => [
            s.start,
            s.end,
            s.projectId,
            s.activityId,
          ])
        ).toStrictEqual([
          [start, start + 10 * 60_000, recountProjectId, null],
          [
            start + 2880 * 60_000,
            start + 2890 * 60_000,
            recountProjectId,
            null,
          ],
        ]);
        expect(classified).toHaveLength(2);
        expect(result.end).toBe(intervalRequest.end);
        expect(result.suggestions[0]?.evidence.map((e) => e.id)).toStrictEqual(
          Array.from({ length: 11 }, (_, minute) => String(minute))
        );
        expect(result.gaps.length).toBeGreaterThan(0);
      })
  );
});
