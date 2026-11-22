import { WorkspaceId } from "@recount/kernel";
import { DateTime, Effect, Latch } from "effect";
import { AsyncResult, AtomRegistry } from "effect/reactivity";
import { describe, expect, it, onTestFinished } from "vite-plus/test";

import { WorkSuggestionError } from "#host/work-suggestions.ts";
import type {
  WorkSuggestionDay,
  WorkSuggestionRequest,
  WorkSuggestions,
} from "#host/work-suggestions.ts";

import {
  cancelWorkSuggestions,
  generateWorkSuggestions,
  workSuggestionDayAtom,
  workSuggestionGenerationAtom,
} from "../../src/features/time-entry/work-suggestions/work-suggestions-state.ts";

const dayRange = {
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  range: { start: DateTime.makeUnsafe(1000), end: DateTime.makeUnsafe(2000) },
};

const request = {
  ...dayRange,
  scope: "day" as const,
  projects: [],
  activities: [],
};

function makeFakeHost() {
  const requests: Array<WorkSuggestionRequest> = [];
  const cancelled: Array<string> = [];
  const completions = new Map<string, () => void>();

  let stored: WorkSuggestionDay = {
    ...dayRange,
    through: null,
    suggestions: [],
  };

  const host: WorkSuggestions = {
    generate: (input) =>
      Effect.callback<WorkSuggestionDay, WorkSuggestionError>((resume) => {
        requests.push(input);
        completions.set(input.runId, () => {
          stored = {
            ...stored,
            through: dayRange.range.end,
            suggestions: [
              {
                id: input.runId,
                interval: dayRange.range,
                projectId: null,
                activityId: null,
                status: { kind: "pending" },
              },
            ],
          };
          resume(Effect.succeed(stored));
        });
      }),
    cancel: (runId) =>
      Effect.sync(() => {
        cancelled.push(runId);
      }),
    getProgress: () =>
      Effect.fail(new WorkSuggestionError({ reason: "unavailable" })),
    getDay: () => Effect.sync(() => stored),
    recordDecision: () => Effect.sync(() => stored),
    onChanged: () => () => {},
  };

  const complete = (runId: string) => {
    const completion = completions.get(runId);

    if (!completion) {
      throw new Error("No pending generation for the run.");
    }

    completion();
  };

  const latestRunId = () => {
    const latest = requests.at(-1);

    if (!latest) {
      throw new Error("No generation request was made.");
    }

    return latest.runId;
  };

  return { host, requests, cancelled, complete, latestRunId };
}

function makeRegistry() {
  const registry = AtomRegistry.make();

  onTestFinished(() => {
    registry.dispose();
  });

  return registry;
}

const storedIds = (
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) =>
  AsyncResult.getOrElse(
    registry.get(workSuggestionDayAtom(host, dayRange)),
    () => null
  )?.suggestions.map(({ id }) => id);

describe("Work Suggestion day", () => {
  it("shares one atom between equal day ranges built apart", () => {
    const { host } = makeFakeHost();

    expect(
      workSuggestionDayAtom(host, {
        workspaceId: dayRange.workspaceId,
        range: {
          start: DateTime.makeUnsafe(1000),
          end: DateTime.makeUnsafe(2000),
        },
      })
    ).toBe(workSuggestionDayAtom(host, dayRange));
  });
});

describe("Work Suggestion generation", () => {
  it("keeps the stored day and exposes a failure for its day", async () => {
    const registry = makeRegistry();
    const host = makeFakeHost();

    const pending = generateWorkSuggestions(registry, host.host, request);
    host.complete(host.latestRunId());
    await pending;
    const runId = host.latestRunId();

    await generateWorkSuggestions(
      registry,
      {
        ...host.host,
        generate: () =>
          Effect.fail(
            new WorkSuggestionError({ reason: "historyUnavailable" })
          ),
      },
      request
    );

    expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
      kind: "failed",
      dayRange,
      reason: "historyUnavailable",
    });
    expect(storedIds(registry, host.host)).toStrictEqual([runId]);
  });

  it("refreshes the stored day when a run completes", async () => {
    const registry = makeRegistry();
    const host = makeFakeHost();

    expect(storedIds(registry, host.host)).toStrictEqual([]);
    const pending = generateWorkSuggestions(registry, host.host, request);
    const runId = host.latestRunId();
    host.complete(runId);
    await pending;

    expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
      kind: "idle",
    });
    expect(storedIds(registry, host.host)).toStrictEqual([runId]);
  });

  it("waits for cancellation before admitting another run", async () => {
    const registry = makeRegistry();
    const host = makeFakeHost();
    const cleanup = Latch.makeUnsafe();

    const delayedHost: WorkSuggestions = {
      ...host.host,
      cancel: (runId) =>
        host.host.cancel(runId).pipe(Effect.andThen(cleanup.await)),
    };

    const pending = generateWorkSuggestions(registry, delayedHost, request);
    const runId = host.latestRunId();
    const cancelling = cancelWorkSuggestions(registry, delayedHost);
    await generateWorkSuggestions(registry, delayedHost, request);

    expect(host.requests).toHaveLength(1);
    expect(host.cancelled).toStrictEqual([runId]);
    expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
      kind: "cancelling",
      runId,
      dayRange,
    });

    await Effect.runPromise(cleanup.open);
    await cancelling;

    const replacement = generateWorkSuggestions(registry, delayedHost, request);

    const nextRunId = host.latestRunId();
    host.complete(runId);
    await pending;
    expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
      kind: "generating",
      runId: nextRunId,
      dayRange,
      progress: null,
    });
    host.complete(nextRunId);
    await replacement;
    expect(storedIds(registry, host.host)).toStrictEqual([nextRunId]);
  });

  it("keeps a run cancellable after a lost cancel request, without admitting another run", async () => {
    const registry = makeRegistry();
    const host = makeFakeHost();

    const pending = generateWorkSuggestions(registry, host.host, request);
    const runId = host.latestRunId();
    await cancelWorkSuggestions(registry, {
      ...host.host,
      cancel: () => Effect.die(new Error("The cancel request was lost.")),
    });
    await generateWorkSuggestions(registry, host.host, request);
    expect(host.requests).toHaveLength(1);
    expect(registry.get(workSuggestionGenerationAtom)).toMatchObject({
      kind: "generating",
      runId,
    });
    await cancelWorkSuggestions(registry, host.host);
    expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
      kind: "idle",
    });
    host.complete(runId);
    await pending;
    expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
      kind: "idle",
    });
  });

  it("prevents duplicate generation while a run is in flight", async () => {
    const registry = makeRegistry();
    const host = makeFakeHost();

    const firstPending = generateWorkSuggestions(registry, host.host, request);

    const firstRunId = host.latestRunId();
    await generateWorkSuggestions(registry, host.host, request);
    expect(host.requests).toHaveLength(1);
    host.complete(firstRunId);
    await firstPending;
    expect(host.requests[0]).toStrictEqual({ ...request, runId: firstRunId });
  });
});
