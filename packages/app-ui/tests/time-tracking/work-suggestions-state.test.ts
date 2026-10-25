import { WorkspaceId } from "@recount/kernel";
import { Deferred, Effect } from "effect";
import { AsyncResult, AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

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
} from "../../src/features/time-tracking/work-suggestions/work-suggestions-state.ts";

const dayRange = {
  workspaceId: WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057"),
  start: 1000,
  end: 2000,
};

const request = {
  ...dayRange,
  scope: "day" as const,
  projects: [],
  activities: [],
};

function createHost() {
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
            through: dayRange.end,
            suggestions: [
              {
                id: input.runId,
                start: dayRange.start,
                end: dayRange.end,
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
    progress: () =>
      Effect.fail(new WorkSuggestionError({ reason: "unavailable" })),
    listForDay: () => Effect.sync(() => stored),
    recordDecision: () => Effect.sync(() => stored),
    onDayChanged: () => () => {},
    getSettings: Effect.die(new Error("Not used by these tests")),
    setSettings: () => Effect.die(new Error("Not used by these tests")),
    setActiveWorkspace: () => Effect.die(new Error("Not used by these tests")),
    takeDayToOpen: Effect.succeed(null),
    onDayToOpen: () => () => {},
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

const storedIds = (
  registry: AtomRegistry.AtomRegistry,
  host: WorkSuggestions
) =>
  AsyncResult.getOrElse(
    registry.get(workSuggestionDayAtom(host, dayRange)),
    () => null
  )?.suggestions.map(({ id }) => id);

describe("Work Suggestion generation", () => {
  it.each([
    "historyUnavailable",
    "appleIntelligenceOff",
    "invalidResult",
  ] as const)(
    "keeps the stored day and exposes %s failures for its day",
    async (reason) => {
      const registry = AtomRegistry.make();
      const host = createHost();

      try {
        const pending = generateWorkSuggestions(registry, host.host, request);
        host.complete(host.latestRunId());
        await pending;
        const runId = host.latestRunId();

        await generateWorkSuggestions(
          registry,
          {
            ...host.host,
            generate: () => Effect.fail(new WorkSuggestionError({ reason })),
          },
          request
        );

        expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
          kind: "failed",
          dayRange,
          reason,
        });
        expect(storedIds(registry, host.host)).toStrictEqual([runId]);
      } finally {
        registry.dispose();
      }
    }
  );

  it("refreshes the stored day when a run completes", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();

    try {
      expect(storedIds(registry, host.host)).toStrictEqual([]);
      const pending = generateWorkSuggestions(registry, host.host, request);
      const runId = host.latestRunId();
      host.complete(runId);
      await pending;

      expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
        kind: "idle",
      });
      expect(storedIds(registry, host.host)).toStrictEqual([runId]);
    } finally {
      registry.dispose();
    }
  });

  it("waits for cancellation before admitting another run", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();
    const cleanup = Deferred.makeUnsafe<boolean>();

    const delayedHost: WorkSuggestions = {
      ...host.host,
      cancel: (runId) =>
        host.host.cancel(runId).pipe(Effect.andThen(Deferred.await(cleanup))),
    };

    try {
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
        error: null,
      });

      await Effect.runPromise(Deferred.succeed(cleanup, true));
      await cancelling;

      const replacement = generateWorkSuggestions(
        registry,
        delayedHost,
        request
      );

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
    } finally {
      registry.dispose();
    }
  });

  it("keeps a failed cancellation retryable without admitting another run", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();

    try {
      const pending = generateWorkSuggestions(registry, host.host, request);
      const runId = host.latestRunId();
      await cancelWorkSuggestions(registry, {
        ...host.host,
        cancel: () =>
          Effect.fail(new WorkSuggestionError({ reason: "failed" })),
      });
      await generateWorkSuggestions(registry, host.host, request);
      expect(host.requests).toHaveLength(1);
      expect(registry.get(workSuggestionGenerationAtom)).toStrictEqual({
        kind: "cancelling",
        runId,
        dayRange,
        error: "failed",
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
    } finally {
      registry.dispose();
    }
  });

  it("prevents duplicate generation while a run is in flight", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();

    try {
      const firstPending = generateWorkSuggestions(
        registry,
        host.host,
        request
      );

      const firstRunId = host.latestRunId();
      await generateWorkSuggestions(registry, host.host, request);
      expect(host.requests).toHaveLength(1);
      host.complete(firstRunId);
      await firstPending;
      expect(host.requests[0]).toStrictEqual({ ...request, runId: firstRunId });
    } finally {
      registry.dispose();
    }
  });
});
