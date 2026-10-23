import { describe, expect, it } from "@effect/vitest";
import { Deferred, Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { WorkSuggestionError } from "#host/work-suggestions.ts";
import type {
  WorkSuggestionRequest,
  WorkSuggestionResult,
  WorkSuggestions,
} from "#host/work-suggestions.ts";

import {
  cancelWorkSuggestions,
  clearWorkSuggestions,
  generateWorkSuggestions,
  workSuggestionsAtom,
} from "../../src/features/time-tracking/work-suggestions/work-suggestions-state.ts";

const request = { start: 1000, end: 2000, projects: [], activities: [] };

function createHost() {
  const requests: Array<WorkSuggestionRequest> = [];
  const cancelled: Array<string> = [];
  const completions = new Map<string, (result: WorkSuggestionResult) => void>();

  const host: WorkSuggestions = {
    generate: (input) =>
      Effect.callback<WorkSuggestionResult, WorkSuggestionError>((resume) => {
        requests.push(input);
        completions.set(input.runId, (result) => {
          resume(Effect.succeed(result));
        });
      }),
    cancel: (runId) =>
      Effect.sync(() => {
        cancelled.push(runId);
      }),
    progress: () =>
      Effect.fail(new WorkSuggestionError({ reason: "unavailable" })),
  };

  const complete = (runId: string) => {
    const completion = completions.get(runId);

    if (!completion) {
      throw new Error("No pending generation for the run.");
    }

    completion({
      runId,
      start: request.start,
      end: request.end,
      suggestions: [
        {
          id: runId,
          start: request.start,
          end: request.end,
          projectId: null,
          activityId: null,
          evidence: [],
          uncertainBoundaries: false,
        },
      ],
      gaps: [],
      observationCount: 0,
    });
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

describe("in-memory Work Suggestions", () => {
  it.each(["historyUnavailable", "unavailable", "invalidResult"] as const)(
    "retains the last suggestions and exposes %s failures",
    async (reason) => {
      const registry = AtomRegistry.make();
      const host = createHost();

      try {
        const pending = generateWorkSuggestions(registry, host.host, request);
        host.complete(host.latestRunId());
        await pending;
        const { suggestions } = registry.get(workSuggestionsAtom);

        await generateWorkSuggestions(
          registry,
          {
            ...host.host,
            generate: () => Effect.fail(new WorkSuggestionError({ reason })),
          },
          request
        );

        expect(registry.get(workSuggestionsAtom)).toStrictEqual({
          generation: { kind: "failed", reason },
          suggestions,
        });
        clearWorkSuggestions(registry, host.host);
        expect(registry.get(workSuggestionsAtom)).toStrictEqual({
          generation: { kind: "idle" },
          suggestions: [],
        });
      } finally {
        registry.dispose();
      }
    }
  );

  it("keeps cancellation pending across view changes and ignores late results", async () => {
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
      clearWorkSuggestions(registry, delayedHost);
      await generateWorkSuggestions(registry, delayedHost, request);

      expect(host.requests).toHaveLength(1);
      expect(host.cancelled).toStrictEqual([runId]);
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        generation: { kind: "cancelling", runId, error: null },
        suggestions: [],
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
      expect(registry.get(workSuggestionsAtom).generation).toStrictEqual({
        kind: "generating",
        runId: nextRunId,
        progress: null,
      });
      host.complete(nextRunId);
      await replacement;
      expect(
        registry.get(workSuggestionsAtom).suggestions.map((s) => s.id)
      ).toStrictEqual([nextRunId]);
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
      expect(registry.get(workSuggestionsAtom).generation).toStrictEqual({
        kind: "cancelling",
        runId,
        error: "failed",
      });
      await cancelWorkSuggestions(registry, host.host);
      expect(registry.get(workSuggestionsAtom).generation).toStrictEqual({
        kind: "idle",
      });
      host.complete(runId);
      await pending;
      expect(registry.get(workSuggestionsAtom).suggestions).toStrictEqual([]);
    } finally {
      registry.dispose();
    }
  });

  it("cancels and clears, ignoring a delayed successful response", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();

    try {
      const pending = generateWorkSuggestions(registry, host.host, request);
      const runId = host.latestRunId();
      clearWorkSuggestions(registry, host.host);
      expect(host.cancelled).toStrictEqual([runId]);
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        generation: { kind: "cancelling", runId, error: null },
        suggestions: [],
      });

      host.complete(runId);
      await pending;
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        generation: { kind: "idle" },
        suggestions: [],
      });
    } finally {
      registry.dispose();
    }
  });

  it("stores only the generated list and clears it when leaving the view", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();

    try {
      const pending = generateWorkSuggestions(registry, host.host, request);
      const runId = host.latestRunId();
      host.complete(runId);
      await pending;

      const state = registry.get(workSuggestionsAtom);

      expect(state.generation).toStrictEqual({ kind: "idle" });
      expect(
        state.suggestions.map((suggestion) => suggestion.id)
      ).toStrictEqual([runId]);
      clearWorkSuggestions(registry, host.host);
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        generation: { kind: "idle" },
        suggestions: [],
      });
    } finally {
      registry.dispose();
    }
  });

  it("prevents duplicate generation and rejects cancelled responses over a newer run", async () => {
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

      await cancelWorkSuggestions(registry, host.host);
      const nextPending = generateWorkSuggestions(registry, host.host, request);
      const nextRunId = host.latestRunId();
      host.complete(firstRunId);
      await firstPending;
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        generation: { kind: "generating", runId: nextRunId, progress: null },
        suggestions: [],
      });

      host.complete(nextRunId);
      await nextPending;
      expect(
        registry
          .get(workSuggestionsAtom)
          .suggestions.map((suggestion) => suggestion.id)
      ).toStrictEqual([nextRunId]);
      expect(host.cancelled).toStrictEqual([firstRunId]);
      expect(host.requests[0]).toStrictEqual({ ...request, runId: firstRunId });
    } finally {
      registry.dispose();
    }
  });
});
