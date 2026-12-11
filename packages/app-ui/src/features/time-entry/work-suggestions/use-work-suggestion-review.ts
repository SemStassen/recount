import { RegistryContext } from "@effect/atom-react";
import {
  canAssignActivity,
  canAssignProject,
} from "@recount/domain/time-entry";
import * as TimeRange from "@recount/kernel/time-range";
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Duration, Effect, Exit, Struct } from "effect";
import { use } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import type {
  ReviewedWorkSuggestion,
  WorkSuggestionDay,
  WorkSuggestionDecision,
} from "#host/work-suggestions.ts";
import { runForkTrackEvent } from "#runtime/runtime.ts";
import { usePendingRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";

import { calendarTimeEntriesQuery } from "../calendar-time-entries-query.ts";
import type { TimeEntryForm } from "../time-entry-editor/time-entry-form-schema.ts";
import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useTimeEntryWrites } from "../time-entry-editor/use-time-entry-writes.ts";
import type { TimeEntryWrites } from "../time-entry-editor/use-time-entry-writes.ts";
import { useWorkSuggestionsHost } from "./use-work-suggestions.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

const minimumUnloggedPart = Duration.minutes(1);

function knownId<Id>(knownIds: ReadonlySet<Id>, id: Id | null) {
  if (id === null || !knownIds.has(id)) {
    return null;
  }

  return id;
}

interface AcceptSuggestionsOptions {
  readonly day: WorkSuggestionDay;
  readonly suggestions: ReadonlyArray<ReviewedWorkSuggestion>;
  readonly unloggedParts: (
    suggestion: ReviewedWorkSuggestion
  ) => ReadonlyArray<ReviewedWorkSuggestion["interval"]>;
  readonly knownClassification: (
    suggestion: ReviewedWorkSuggestion
  ) => Pick<TimeEntryForm, "projectId" | "activityId">;
  readonly createTimeEntry: TimeEntryWrites["create"];
  readonly record: (
    day: WorkSuggestionDay,
    decision: WorkSuggestionDecision
  ) => Promise<void>;
}

const acceptSuggestions = Effect.fnUntraced(function* ({
  day,
  suggestions,
  unloggedParts,
  knownClassification,
  createTimeEntry,
  record,
}: AcceptSuggestionsOptions) {
  for (const suggestion of suggestions) {
    for (const part of unloggedParts(suggestion)) {
      yield* createTimeEntry({
        interval: part,
        notes: "",
        ...knownClassification(suggestion),
      });
    }

    yield* Effect.promise(async () => {
      await record(day, { kind: "accepted", suggestionId: suggestion.id });
    });
  }
});

/**
 * Review steps on a stored day. Accept creates Time Entries only for the time that no Time Entry
 * covers. Then it records the decision. If a write fails, the suggestion stays pending, and a
 * second accept fills only the remaining parts. If the user deleted or archived the Project or
 * Activity after generation, it counts as unknown. Then accept asks for a different one and does
 * not fail on the server.
 */
export function useWorkSuggestionReview(editor: TimeEntryEditor) {
  const host = useWorkSuggestionsHost();
  const registry = use(RegistryContext);
  const toast = useToastManager();
  const writes = useTimeEntryWrites();
  const [runEffect, isPending] = usePendingRunner(useWorkspaceRunner());
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const activities = useWorkspaceQuerySuspense(listActivitiesQuery);
  const timeEntries = useWorkspaceQuerySuspense(calendarTimeEntriesQuery);

  const projectIds = new Set(
    projects.filter(canAssignProject).map(({ id }) => id)
  );

  const activityIds = new Set(
    activities.filter(canAssignActivity).map(({ id }) => id)
  );

  const logged = timeEntries.map(({ interval }) => interval);

  const knownClassification = (suggestion: ReviewedWorkSuggestion) => ({
    projectId: knownId(projectIds, suggestion.projectId),
    activityId: knownId(activityIds, suggestion.activityId),
  });

  const isKnown = (suggestion: ReviewedWorkSuggestion) => {
    const { projectId, activityId } = knownClassification(suggestion);

    return (
      projectId !== null &&
      (suggestion.activityId === null || activityId !== null)
    );
  };

  function unloggedParts(suggestion: ReviewedWorkSuggestion) {
    return TimeRange.subtract(suggestion.interval, logged).filter((part) =>
      Duration.isGreaterThanOrEqualTo(
        DateTime.distance(part.start, part.end),
        minimumUnloggedPart
      )
    );
  }

  async function record(
    day: WorkSuggestionDay,
    decision: WorkSuggestionDecision
  ) {
    const dayRange = Struct.pick(day, ["workspaceId", "range"]);

    const exit = await Effect.runPromiseExit(
      host.recordDecision(dayRange, decision)
    );

    registry.refresh(workSuggestionDayAtom(host, dayRange));

    // A different run can have replaced the suggestion, for example when the user regenerated the
    // day.
    const isRecorded =
      Exit.isSuccess(exit) &&
      exit.value.suggestions.some(
        ({ id, status }) =>
          id === decision.suggestionId && status.kind === decision.kind
      );

    if (isRecorded) {
      runForkTrackEvent({
        name: "suggestion_reviewed",
        decision: decision.kind,
      });

      return;
    }

    toast.add({
      type: "error",
      title: "Couldn't save your review",
      description: "The suggestion is still open. Try again.",
    });
  }

  /**
   * Opens the suggestion as a draft in the editor. Save accepts the suggestion. The panel can
   * dismiss it. If exactly one part is not logged, the draft covers that part. Otherwise it covers
   * the full suggestion.
   */
  function edit(
    day: WorkSuggestionDay,
    suggestion: ReviewedWorkSuggestion,
    zone: DateTime.TimeZone
  ) {
    const parts = unloggedParts(suggestion);
    const onlyPart = parts.length === 1 ? parts[0] : undefined;
    editor.handleCreateFrom(
      zone,
      {
        interval: onlyPart ?? suggestion.interval,
        ...knownClassification(suggestion),
      },
      {
        onAccepted: () => {
          void record(day, { kind: "accepted", suggestionId: suggestion.id });
        },
        dismiss: async () => {
          await record(day, { kind: "dismissed", suggestionId: suggestion.id });
        },
      }
    );
  }

  return {
    isPending,
    edit,
    knownSuggestions: (day: WorkSuggestionDay) =>
      day.suggestions.filter(
        (suggestion) =>
          suggestion.status.kind === "pending" && isKnown(suggestion)
      ),
    /** In order. Stops at the first failure, so one problem shows one toast. */
    acceptAll: async (
      day: WorkSuggestionDay,
      suggestions: ReadonlyArray<ReviewedWorkSuggestion>
    ) => {
      await runEffect(
        acceptSuggestions({
          day,
          suggestions,
          unloggedParts,
          knownClassification,
          createTimeEntry: writes.create,
          record,
        })
      );
    },
  };
}
