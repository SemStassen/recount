import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import { WorkSuggestionError } from "#platform/work-suggestions.ts";
import type {
  WorkSuggestionRequest,
  WorkSuggestionResult,
  WorkSuggestions,
} from "#platform/work-suggestions.ts";

import {
  cancelWorkSuggestions,
  clearWorkSuggestions,
  generateWorkSuggestions,
  workSuggestionsAtom,
} from "./work-suggestions-state.ts";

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
  it("cancels and clears, ignoring a delayed successful response", async () => {
    const registry = AtomRegistry.make();
    const host = createHost();

    try {
      const pending = generateWorkSuggestions(registry, host.host, request);
      const runId = host.latestRunId();
      clearWorkSuggestions(registry, host.host);
      expect(host.cancelled).toStrictEqual([runId]);
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        runId: null,
        suggestions: [],
      });

      host.complete(runId);
      await pending;
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        runId: null,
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

      expect(state.runId).toBeNull();
      expect(
        state.suggestions.map((suggestion) => suggestion.id)
      ).toStrictEqual([runId]);
      clearWorkSuggestions(registry, host.host);
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        runId: null,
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

      cancelWorkSuggestions(registry, host.host);
      const nextPending = generateWorkSuggestions(registry, host.host, request);
      const nextRunId = host.latestRunId();
      host.complete(firstRunId);
      await firstPending;
      expect(registry.get(workSuggestionsAtom)).toStrictEqual({
        runId: nextRunId,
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
