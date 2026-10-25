import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Effect, Exit, Struct } from "effect";
import { Atom } from "effect/reactivity";
import { use } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import {
  getActiveTimerQuery,
  listTimeEntriesQuery,
} from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import type {
  ReviewedWorkSuggestion,
  WorkSuggestionDay,
  WorkSuggestionDecision,
} from "#host/work-suggestions.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useTimeEntryWrites } from "../time-entry-editor/use-time-entry-writes.ts";
import { useWorkSuggestionsHost } from "./use-work-suggestions.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

const isPending = (suggestion: ReviewedWorkSuggestion) =>
  suggestion.status.kind === "pending";

// Shared by every caller, so a second accept never starts while one is creating Time Entries.
const isReviewingAtom = Atom.make(false).pipe(Atom.keepAlive);

/**
 * Review steps on a stored day. Accepting creates Time Entries only for the time no Time Entry or
 * running timer covers yet, then records the decision, so a failed write leaves the suggestion
 * pending and accepting it again fills only the rest. A Project deleted or an Activity archived
 * since generation counts as unknown, so accepting asks for another one instead of failing on the
 * server.
 */
export function useWorkSuggestionReview(editor: TimeEntryEditor) {
  const host = useWorkSuggestionsHost();
  const registry = use(RegistryContext);
  const toast = useToastManager();
  const writes = useTimeEntryWrites();
  const isReviewing = useAtomValue(isReviewingAtom);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const timeEntries = useWorkspaceAtomSuspense(listTimeEntriesQuery);
  const timer = useWorkspaceAtomSuspense(getActiveTimerQuery);
  const projectIds = new Set(projects.map(({ id }) => id));

  const activityIds = new Set(
    activities
      .filter(({ archivedAt }) => archivedAt === null)
      .map(({ id }) => id)
  );

  // A running timer logs everything from its start on.
  const logged = [
    ...timeEntries.map(({ startedAt, stoppedAt }) => ({
      start: startedAt.epochMilliseconds,
      end: stoppedAt.epochMilliseconds,
    })),
    ...(timer === null
      ? []
      : [
          {
            start: timer.startedAt.epochMilliseconds,
            end: Number.POSITIVE_INFINITY,
          },
        ]),
  ];

  const knownClassification = (suggestion: ReviewedWorkSuggestion) => ({
    projectId:
      suggestion.projectId !== null && projectIds.has(suggestion.projectId)
        ? suggestion.projectId
        : null,
    activityId:
      suggestion.activityId !== null && activityIds.has(suggestion.activityId)
        ? suggestion.activityId
        : null,
  });

  /** Its Project still exists, and its Activity, if it names one, is still in use. */
  const isKnown = (suggestion: ReviewedWorkSuggestion) => {
    const { projectId, activityId } = knownClassification(suggestion);

    return (
      projectId !== null &&
      (suggestion.activityId === null || activityId !== null)
    );
  };

  /** The parts of a suggestion nothing logged covers. */
  function unloggedParts(suggestion: ReviewedWorkSuggestion) {
    let parts = [{ start: suggestion.start, end: suggestion.end }];

    for (const interval of logged) {
      parts = parts.flatMap((part) =>
        interval.end <= part.start || part.end <= interval.start
          ? [part]
          : [
              ...(part.start < interval.start
                ? [{ start: part.start, end: interval.start }]
                : []),
              ...(interval.end < part.end
                ? [{ start: interval.end, end: part.end }]
                : []),
            ]
      );
    }

    // A sliver, such as a timer stopped a few seconds after the suggestion ends, is not an entry.
    return parts.filter(({ start, end }) => end - start >= 60_000);
  }

  async function exclusively(step: () => Promise<void>) {
    if (registry.get(isReviewingAtom)) {
      return;
    }

    registry.set(isReviewingAtom, true);

    try {
      await step();
    } finally {
      registry.set(isReviewingAtom, false);
    }
  }

  async function record(
    day: WorkSuggestionDay,
    decision: WorkSuggestionDecision
  ) {
    const dayRange = Struct.pick(day, ["workspaceId", "start", "end"]);

    const exit = await Effect.runPromiseExit(
      host.recordDecision(dayRange, decision)
    );

    registry.refresh(workSuggestionDayAtom(host, dayRange));

    // The suggestion may have been replaced meanwhile, such as by regenerating the day.
    const isRecorded =
      Exit.isSuccess(exit) &&
      exit.value.suggestions.some(
        ({ id, status }) =>
          id === decision.suggestionId && status.kind === decision.kind
      );

    if (!isRecorded) {
      toast.add({
        type: "error",
        title: "Couldn't save your review",
        description: "The suggestion is still open. Try again.",
      });
    }
  }

  /** Creates Time Entries for the unlogged parts, then records the acceptance. */
  async function acceptUnlogged(
    day: WorkSuggestionDay,
    suggestion: ReviewedWorkSuggestion
  ) {
    for (const part of unloggedParts(suggestion)) {
      // oxlint-disable-next-line no-await-in-loop -- One write in flight keeps the parts in order.
      const isCreated = await writes.create({
        startedAt: DateTime.makeUnsafe(part.start),
        stoppedAt: DateTime.makeUnsafe(part.end),
        ...knownClassification(suggestion),
      });

      if (!isCreated) {
        return false;
      }
    }

    await record(day, { kind: "accepted", suggestionId: suggestion.id });

    return true;
  }

  /**
   * Opens the suggestion as an editable draft; saving it accepts the suggestion. The draft spans
   * the unlogged part when exactly one is left, otherwise the whole suggestion.
   */
  function edit(
    day: WorkSuggestionDay,
    suggestion: ReviewedWorkSuggestion,
    zone: DateTime.TimeZone
  ) {
    const parts = unloggedParts(suggestion);
    const [onlyPart] = parts;

    const { start, end } =
      parts.length === 1 && onlyPart !== undefined ? onlyPart : suggestion;

    editor.handleCreateFrom(
      zone,
      {
        startedAt: DateTime.makeUnsafe(start),
        stoppedAt: DateTime.makeUnsafe(end),
        ...knownClassification(suggestion),
      },
      () => {
        void record(day, { kind: "accepted", suggestionId: suggestion.id });
      }
    );
  }

  return {
    isReviewing,
    edit,
    /**
     * Accepts a known suggestion as suggested, and one already fully logged without a Time Entry;
     * otherwise opens the draft to pick.
     */
    accept: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion,
      zone: DateTime.TimeZone
    ) => {
      await exclusively(async () => {
        if (isKnown(suggestion) || unloggedParts(suggestion).length === 0) {
          await acceptUnlogged(day, suggestion);
        } else {
          edit(day, suggestion, zone);
        }
      });
    },
    /** Pending suggestions Accept all can take as suggested; the rest need a decision. */
    knownSuggestions: (day: WorkSuggestionDay) =>
      day.suggestions.filter(
        (suggestion) => isPending(suggestion) && isKnown(suggestion)
      ),
    /** In order, stopping at the first failure so one problem shows one toast. */
    acceptAll: async (
      day: WorkSuggestionDay,
      suggestions: ReadonlyArray<ReviewedWorkSuggestion>
    ) => {
      await exclusively(async () => {
        for (const suggestion of suggestions) {
          // oxlint-disable-next-line no-await-in-loop -- One write in flight keeps them in order.
          if (!(await acceptUnlogged(day, suggestion))) {
            return;
          }
        }
      });
    },
    dismiss: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion
    ) => {
      await exclusively(async () => {
        await record(day, { kind: "dismissed", suggestionId: suggestion.id });
      });
    },
  };
}
