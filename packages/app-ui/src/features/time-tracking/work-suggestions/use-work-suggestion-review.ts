import { RegistryContext } from "@effect/atom-react";
import type { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Effect, Exit, Option, Struct } from "effect";
import { use } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";
import type {
  ReviewedWorkSuggestion,
  WorkSuggestionDay,
  WorkSuggestionReview,
} from "#host/work-suggestions.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useTimeEntryWrites } from "../time-entry-editor/use-time-entry-writes.ts";
import { splitInstant } from "../time-entry-interval.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

const isPending = (suggestion: ReviewedWorkSuggestion) =>
  suggestion.status.kind === "pending";

/** Suggestion edges are fuzzy, so work this close to an entry naming the same thing continues it. */
const CONTINUES_ENTRY_MILLIS = 5 * 60_000;

/**
 * Review steps on a stored day. Accepting writes the Time Entry first and records the decision
 * only after the server confirmed it, so a failed write leaves the suggestion pending. Accepting
 * work that touches a Time Entry naming the same Project and Activity extends that entry. A
 * Project deleted or an Activity archived since generation counts as unknown, so accepting asks
 * for another one instead of failing on the server.
 */
export function useWorkSuggestionReview(
  editor: TimeEntryEditor,
  timeEntries: ReadonlyArray<CompletedTimeEntry>
) {
  const { workSuggestions } = useAppHost();

  if (workSuggestions.kind === "unsupported") {
    throw new Error("Work Suggestions are not supported by this host.");
  }

  const host = workSuggestions.operations;
  const registry = use(RegistryContext);
  const toast = useToastManager();
  const writes = useTimeEntryWrites();
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const projectIds = new Set(projects.map(({ id }) => id));

  const activityIds = new Set(
    activities
      .filter(({ archivedAt }) => archivedAt === null)
      .map(({ id }) => id)
  );

  const named = (suggestion: ReviewedWorkSuggestion) => ({
    projectId:
      suggestion.projectId !== null && projectIds.has(suggestion.projectId)
        ? suggestion.projectId
        : null,
    activityId:
      suggestion.activityId !== null && activityIds.has(suggestion.activityId)
        ? suggestion.activityId
        : null,
  });

  async function record(day: WorkSuggestionDay, review: WorkSuggestionReview) {
    const key = Struct.pick(day, ["workspaceId", "start", "end"]);
    const exit = await Effect.runPromiseExit(host.review(key, review));

    registry.refresh(workSuggestionDayAtom(host, key));

    // The suggestion may have been replaced meanwhile, such as by regenerating the day.
    const isRecorded =
      Exit.isSuccess(exit) &&
      (review.kind !== "accepted" ||
        exit.value.suggestions.some(
          ({ id, status }) =>
            id === review.suggestionId && status.kind === "accepted"
        ));

    if (!isRecorded) {
      toast.add({
        type: "error",
        title: "Couldn't save your review",
        description:
          review.kind === "accepted"
            ? "The time entry was saved, but its suggestion is still open. Dismiss it so the time isn't counted twice."
            : "The suggestion is unchanged. Try again.",
      });
    }

    return Exit.isSuccess(exit) ? Option.some(exit.value) : Option.none();
  }

  /** Opens the suggestion as an editable draft; saving it accepts the suggestion. */
  function edit(
    day: WorkSuggestionDay,
    suggestion: ReviewedWorkSuggestion,
    zone: DateTime.TimeZone
  ) {
    editor.handleCreateFrom(
      zone,
      {
        startedAt: DateTime.makeUnsafe(suggestion.start),
        stoppedAt: DateTime.makeUnsafe(suggestion.end),
        ...named(suggestion),
      },
      () => {
        void record(day, { kind: "accepted", suggestionId: suggestion.id });
      }
    );
  }

  /** Resolves to the entry now holding the suggestion, or None when the write failed. */
  async function acceptAsIs(
    day: WorkSuggestionDay,
    suggestion: ReviewedWorkSuggestion,
    entries: ReadonlyArray<CompletedTimeEntry>
  ) {
    const { projectId, activityId } = named(suggestion);

    const continued = entries.find(
      (entry) =>
        entry.projectId === projectId &&
        entry.activityId === activityId &&
        entry.startedAt.epochMilliseconds <=
          suggestion.end + CONTINUES_ENTRY_MILLIS &&
        entry.stoppedAt.epochMilliseconds >=
          suggestion.start - CONTINUES_ENTRY_MILLIS
    );

    const written =
      continued === undefined
        ? await writes.create({
            startedAt: DateTime.makeUnsafe(suggestion.start),
            stoppedAt: DateTime.makeUnsafe(suggestion.end),
            projectId,
            activityId,
          })
        : await writes.update(continued.id, {
            startedAt: DateTime.makeUnsafe(
              Math.min(continued.startedAt.epochMilliseconds, suggestion.start)
            ),
            stoppedAt: DateTime.makeUnsafe(
              Math.max(continued.stoppedAt.epochMilliseconds, suggestion.end)
            ),
          });

    if (Option.isSome(written)) {
      await record(day, { kind: "accepted", suggestionId: suggestion.id });
    }

    return written;
  }

  return {
    isWriting: writes.isWriting,
    edit,
    /**
     * Accepts as suggested when its Project is known and its Activity, if any, is still in use;
     * otherwise opens the draft to pick them.
     */
    accept: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion,
      zone: DateTime.TimeZone
    ) => {
      const { projectId, activityId } = named(suggestion);

      if (
        projectId === null ||
        (suggestion.activityId !== null && activityId === null)
      ) {
        edit(day, suggestion, zone);

        return;
      }

      await acceptAsIs(day, suggestion, timeEntries);
    },
    /** Pending suggestions naming both a Project and an Activity; the rest need a decision. */
    knownSuggestions: (day: WorkSuggestionDay) =>
      day.suggestions.filter((suggestion) => {
        const { projectId, activityId } = named(suggestion);

        return (
          isPending(suggestion) && projectId !== null && activityId !== null
        );
      }),
    /** One at a time, so each suggestion can continue the entry the one before it wrote. */
    acceptAll: async (
      day: WorkSuggestionDay,
      suggestions: ReadonlyArray<ReviewedWorkSuggestion>
    ) => {
      let entries = timeEntries;

      for (const suggestion of suggestions) {
        // oxlint-disable-next-line no-await-in-loop -- Accepting in order keeps one write in flight.
        const written = await acceptAsIs(day, suggestion, entries);

        // The next suggestion may continue the entry this one wrote.
        if (Option.isSome(written)) {
          entries = [
            ...entries.filter(({ id }) => id !== written.value.id),
            written.value,
          ];
        }
      }
    },
    dismiss: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion
    ) => {
      await record(day, { kind: "dismissed", suggestionId: suggestion.id });
    },
    /** Splits in the middle, then opens the second part to give it its own Project. */
    split: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion,
      zone: DateTime.TimeZone
    ) => {
      const at = splitInstant(suggestion.start, suggestion.end);

      if (at === null) {
        return;
      }

      const updated = await record(day, {
        kind: "split",
        suggestionId: suggestion.id,
        at,
      });

      const second = Option.getOrUndefined(updated)?.suggestions.find(
        (candidate) => isPending(candidate) && candidate.start === at
      );

      if (Option.isSome(updated) && second) {
        edit(updated.value, second, zone);
      }
    },
    /** Merges with the next suggestion of the day, when that one is still pending. */
    merge: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion
    ) => {
      const next = day.suggestions.find(
        (candidate) =>
          candidate !== suggestion && candidate.start >= suggestion.start
      );

      if (next && isPending(next)) {
        await record(day, {
          kind: "merged",
          suggestionId: suggestion.id,
          nextSuggestionId: next.id,
        });
      }
    },
  };
}
