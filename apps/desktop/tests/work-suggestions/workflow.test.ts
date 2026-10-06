import { assert, describe, it } from "@effect/vitest";
import { WorkSuggestionError } from "@recount/interface/platform";
import { Effect, Fiber, Deferred, Schema } from "effect";

import { applicationIpc } from "../../src/application/bridge/application-bridge.ts";
import { createWorkSuggestionIpcHandlers } from "../../src/application/main/work-suggestions/handlers.ts";
import { WorkSuggestionHost } from "../../src/application/main/work-suggestions/host.ts";
import { compactEvidence } from "../../src/application/main/work-suggestions/preparation.ts";
import { generateWorkSuggestions } from "../../src/application/main/work-suggestions/workflow.ts";

const start = Date.parse("2026-10-02T08:00:00Z");

const request = {
  runId: "run-1",
  start,
  end: start + 86_400_000,
  projects: [{ id: "project-1", name: "Recount" }],
  activities: [{ id: "activity-1", name: "Development" }],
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
      projectId: "project-1",
      activityId: "activity-1",
    }),
  scope = request
) {
  return generateWorkSuggestions(scope, {
    readEvidence: () =>
      Effect.succeed({ start: scope.start, end: scope.end, observations }),
    classify,
    progress: () => {},
  });
}

describe("local interval to suggestions", () => {
  it("keeps recurring evidence in chronological first-occurrence order", () => {
    const evidence = ["A", "B", "C", "A"].map((text, minute) => ({
      ...observation(minute),
      text,
    }));

    const compacted = Schema.decodeUnknownSync(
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

    assert.deepStrictEqual(
      compacted.samples.map((sample: ReadonlyArray<unknown>) => sample[0]),
      [0, 60, 120]
    );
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

        assert.deepStrictEqual(
          result.suggestions.map((s) => [s.start, s.end]),
          [[start, start + 20.5 * 60_000]]
        );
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

        assert.deepStrictEqual(
          result.suggestions.map((s) => [s.start, s.end]),
          [[start, start + 10 * 60_000]]
        );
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

      assert.deepStrictEqual(
        result.suggestions.map((s) => [s.start, s.end]),
        [
          [start, start + 29 * 60_000],
          [start + 30 * 60_000, start + 59 * 60_000],
        ]
      );
    })
  );

  it.effect(
    "combines five consecutive chunks of the same work, including unassigned work and background observations",
    () =>
      Effect.gen(function* () {
        for (const projectId of ["project-1", null]) {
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

          assert.deepStrictEqual(
            result.suggestions.map((s) => [s.start, s.end]),
            [[start, start + 149 * 60_000]]
          );
          assert.strictEqual(result.suggestions[0]?.evidence.length, 150);
        }
      })
  );

  it.effect("leaves chunks shorter than ten minutes unassigned", () =>
    Effect.gen(function* () {
      const result = yield* generate(
        [...Array.from({ length: 10 }, (_, minute) => minute), 9.99].map(
          (minute) => observation(minute)
        ),
        (candidate) =>
          Effect.succeed({
            candidateId: candidate.id,
            projectId: "project-1",
            activityId: null,
          })
      );

      assert.isEmpty(result.suggestions);
      assert.deepStrictEqual(result.gaps, [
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

        const host = yield* WorkSuggestionHost.make({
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
              progress,
            }),
        });

        const handlers = createWorkSuggestionIpcHandlers(host);

        const response = yield* handlers["workSuggestions:generate"](
          request
        ).pipe(Effect.forkChild);

        yield* Deferred.await(entered);
        const progress = yield* host.progress(request.runId);
        assert.strictEqual(progress.phase, "classifying");
        yield* handlers["workSuggestions:cancel"]({ runId: request.runId });

        const error = yield* Fiber.join(response).pipe(
          Effect.flatMap((raw) =>
            applicationIpc.workSuggestions.generate.decode(raw)
          ),
          Effect.flip
        );

        assert.deepStrictEqual(
          error,
          new WorkSuggestionError({ reason: "cancelled" })
        );
        assert.isTrue(hasCleanedUp);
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
                "Conflicting focused contexts must not reach inference"
              )
          );

          assert.isEmpty(result.suggestions);
          assert.deepStrictEqual(result.gaps, [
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

        assert.strictEqual(error.reason, "limitExceeded");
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
              projectId: "project-1",
              activityId: null,
            })
        );

        assert.deepStrictEqual(
          result.suggestions.map((s) => [s.start, s.end]),
          [
            [start, start + 10 * 60_000],
            [start + 30 * 60_000, start + 40 * 60_000],
          ]
        );
        assert.deepStrictEqual(
          result.suggestions[0]?.evidence.map((e) => e.id),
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
                candidate.evidence[0]?.app === "Browser" ? null : "project-1",
              activityId: "activity-1",
            })
        );

        assert.deepStrictEqual(
          result.suggestions.map((s) => [s.start, s.end]),
          [
            [start, start + 10 * 60_000],
            [start + 11 * 60_000, start + 21 * 60_000],
          ]
        );
        assert.isFalse(
          result.suggestions.some((s) =>
            s.evidence.some((e) => e.id === "background" || e.id === "22")
          )
        );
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

          assert.strictEqual(error.reason, "invalidResult");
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
              projectId: "project-1",
              activityId: null,
            });
          },
          intervalRequest
        );

        assert.deepStrictEqual(
          result.suggestions.map((s) => [
            s.start,
            s.end,
            s.projectId,
            s.activityId,
          ]),
          [
            [start, start + 10 * 60_000, "project-1", null],
            [start + 2880 * 60_000, start + 2890 * 60_000, "project-1", null],
          ]
        );
        assert.strictEqual(classified.length, 2);
        assert.strictEqual(result.end, intervalRequest.end);
        assert.deepStrictEqual(
          result.suggestions[0]?.evidence.map((e) => e.id),
          Array.from({ length: 11 }, (_, minute) => String(minute))
        );
        assert.isAbove(result.gaps.length, 0);
      })
  );
});
