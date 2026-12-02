import { describe, expect, it } from "@effect/vitest";
import { WorkSuggestionError } from "@recount/app-ui/host";
import { ActivityId, ProjectId, WorkspaceId } from "@recount/kernel";
import { DateTime, Effect, Exit } from "effect";

import { generateWorkSuggestions } from "./work-suggestion-generation.ts";

const recount = ProjectId.make("00000000-0000-7000-8000-000000000101");

const development = ActivityId.make("00000000-0000-7000-8000-000000000201");

const start = Date.parse("2026-10-02T08:00:00Z");

const minute = 60_000;

const request = {
  runId: "run",
  scope: "day" as const,
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  range: {
    start: DateTime.makeUnsafe(start),
    end: DateTime.makeUnsafe(start + 86_400_000),
  },
  projects: [{ id: recount, name: "Recount" }],
  activities: [{ id: development, name: "Development" }],
};

const observation = (
  at: number,
  app = "Editor",
  focused: boolean | null = true
) => ({
  id: String(at),
  timestamp: start + at * minute,
  app,
  window: "Recount",
  url: null,
  text: "Recount source code",
  display: "display-1",
  focused,
});

type Observation = ReturnType<typeof observation>;

const minutes = (from: number, count: number, app = "Editor") =>
  Array.from({ length: count }, (_, index) => observation(from + index, app));

type Classify = Effect.Success<
  Parameters<typeof generateWorkSuggestions>[1]["acquireClassifier"]
>["classify"];

const assign =
  (projectId: string | null, activityId: string | null = null): Classify =>
  (candidate) =>
    Effect.succeed({ candidateId: candidate.id, projectId, activityId });

const generate = (
  observations: ReadonlyArray<Observation>,
  classify: Classify,
  end = request.range.end.epochMilliseconds
) =>
  generateWorkSuggestions(
    {
      ...request,
      range: { start: request.range.start, end: DateTime.makeUnsafe(end) },
    },
    {
      readEvidence: () =>
        Effect.succeed({
          range: { start: request.range.start, end: DateTime.makeUnsafe(end) },
          observations,
        }),
      acquireClassifier: Effect.succeed({ classify }),
      reportProgress: () => {},
    }
  ).pipe(Effect.scoped);

/** Each rule: the observed work, how the classifier labels it, and the suggestions expected, in minutes. */
const mergeRules: ReadonlyArray<{
  readonly rule: string;
  readonly observations: ReadonlyArray<Observation>;
  readonly classify?: Classify;
  readonly end?: number;
  readonly suggestions: ReadonlyArray<readonly [number, number]>;
  readonly excludedEvidence?: ReadonlyArray<string>;
}> = [
  {
    rule: "a brief ambiguous observation does not split matching work",
    observations: [
      ...minutes(0, 7),
      observation(6.25),
      {
        ...observation(6.25, "Browser"),
        id: "competing",
        display: "display-2",
      },
      ...minutes(6.5, 15),
    ],
    suggestions: [[0, 20.5]],
  },
  {
    rule: "matching chunks merge across a context switch",
    observations: [...minutes(0, 5), ...minutes(5, 6, "Browser")],
    suggestions: [[0, 10]],
  },
  {
    rule: "different unassigned contexts stay separate",
    observations: [...minutes(0, 30), ...minutes(30, 30, "Browser")],
    classify: assign(null),
    suggestions: [
      [0, 29],
      [30, 59],
    ],
  },
  {
    rule: "consecutive chunks of the same assigned work combine, ignoring background windows",
    observations: [...minutes(0, 150), observation(29.5, "Build", false)],
    classify: assign(recount),
    suggestions: [[0, 149]],
    excludedEvidence: ["29.5"],
  },
  {
    rule: "consecutive chunks of the same unassigned work combine",
    observations: minutes(0, 150),
    classify: assign(null),
    suggestions: [[0, 149]],
  },
  {
    rule: "competing focused contexts at one instant are never classified",
    observations: [
      observation(0),
      { ...observation(0, "Browser"), id: "other-0" },
      observation(1),
      { ...observation(1, "Browser"), id: "other-1" },
    ],
    classify: () =>
      Effect.die(new Error("Competing contexts were classified.")),
    suggestions: [],
  },
  {
    rule: "competing focused displays within capture skew are never classified",
    observations: [
      observation(0),
      {
        ...observation(0.01, "Browser"),
        id: "other-0",
        display: "display-2",
      },
      observation(1),
      {
        ...observation(1.01, "Browser"),
        id: "other-1",
        display: "display-2",
      },
    ],
    classify: () =>
      Effect.die(new Error("Competing contexts were classified.")),
    suggestions: [],
  },
  {
    rule: "matching work does not merge across a substantial gap",
    observations: [
      ...minutes(0, 3),
      ...minutes(3, 8, "Browser"),
      ...minutes(30, 11),
    ],
    classify: assign(recount),
    suggestions: [
      [0, 10],
      [30, 40],
    ],
  },
  {
    rule: "brief switches are absorbed but a sustained change starts new work",
    observations: [
      observation(0),
      observation(1, "Chat"),
      ...minutes(2, 2),
      { ...observation(3, "Build", false), id: "background" },
      ...minutes(4, 7),
      ...minutes(11, 11, "Browser"),
      observation(22, "Editor", null),
    ],
    classify: (candidate) =>
      Effect.succeed({
        candidateId: candidate.id,
        projectId: candidate.evidence[0]?.app === "Browser" ? null : recount,
        activityId: development,
      }),
    suggestions: [
      [0, 10],
      [11, 21],
    ],
    excludedEvidence: ["background", "22"],
  },
  {
    rule: "multi-day work is bounded to what was observed",
    observations: [
      observation(2881),
      ...minutes(0, 11),
      observation(2880),
      ...minutes(2882, 9),
    ],
    classify: assign(recount),
    end: start + 3 * 86_400_000,
    suggestions: [
      [0, 10],
      [2880, 2890],
    ],
  },
];

describe("work suggestion generation", () => {
  it.effect.each(mergeRules)(
    "$rule",
    ({ observations, classify, end, suggestions, excludedEvidence = [] }) =>
      Effect.gen(function* () {
        const result = yield* generate(
          observations,
          classify ?? assign(recount, development),
          end
        );

        expect(
          result.suggestions.map((suggestion) => [
            (suggestion.interval.start.epochMilliseconds - start) / minute,
            (suggestion.interval.end.epochMilliseconds - start) / minute,
          ])
        ).toStrictEqual(suggestions);
        expect(
          result.suggestions.flatMap((suggestion) =>
            suggestion.evidence.filter((evidence) =>
              excludedEvidence.includes(evidence.id)
            )
          )
        ).toStrictEqual([]);
      })
  );

  it.effect.each([
    [
      "a foreign project",
      { candidateId: "0", projectId: "foreign", activityId: null },
    ],
    [
      "a foreign activity",
      { candidateId: "0", projectId: null, activityId: "foreign" },
    ],
    [
      "another candidate",
      { candidateId: "missing", projectId: null, activityId: null },
    ],
    ["missing fields", { candidateId: "0" }],
  ] as const)("a classification naming %s is rejected", ([, output]) =>
    Effect.gen(function* () {
      const failure = yield* generate(minutes(0, 2), () =>
        Effect.succeed(output)
      ).pipe(Effect.flip);

      expect(failure.reason).toBe("invalidResult");
    })
  );

  it.effect(
    "a block the classifier fails on stays as work naming nothing",
    () =>
      Effect.gen(function* () {
        const result = yield* generate(
          [...minutes(0, 30), ...minutes(30, 30, "Browser")],
          (candidate, scope) =>
            candidate.evidence[0]?.app === "Browser"
              ? Effect.fail(new WorkSuggestionError({ reason: "failed" }))
              : assign(recount)(candidate, scope)
        );

        expect(
          result.suggestions.map(({ projectId }) => projectId)
        ).toStrictEqual([recount, null]);
      })
  );

  it.effect("dies when the classifier fails every block without a reason", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        generate(minutes(0, 30), () =>
          Effect.fail(new WorkSuggestionError({ reason: "failed" }))
        )
      );

      expect(Exit.hasDies(exit)).toBe(true);
    })
  );

  it.effect("starts no classifier when nothing was recorded", () =>
    Effect.gen(function* () {
      const result = yield* generateWorkSuggestions(request, {
        readEvidence: () =>
          Effect.succeed({
            range: request.range,
            observations: [],
          }),
        acquireClassifier: Effect.die(
          new Error("No classifier is needed without Recorded Activity")
        ),
        reportProgress: () => {},
      }).pipe(Effect.scoped);

      expect(result.suggestions).toStrictEqual([]);
    })
  );
});
