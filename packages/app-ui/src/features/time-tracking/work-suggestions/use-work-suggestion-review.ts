import { RegistryContext } from "@effect/atom-react";
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Effect, Exit, Struct } from "effect";
import { use } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { listTimeEntriesQuery } from "#atoms/time-tracking.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { subtractIntervals } from "#host/work-suggestions.ts";
import type {
  ReviewedWorkSuggestion,
  WorkSuggestionDay,
  WorkSuggestionDecision,
} from "#host/work-suggestions.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useTimeEntryWrites } from "../time-entry-editor/use-time-entry-writes.ts";
import { useWorkSuggestionsHost } from "./use-work-suggestions.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

/**
 * Review steps on a stored day. Accept creates Time Entries only for the time that no Time Entry
 * covers. Then it records the decision. If a write fails, the suggestion stays pending, and a
 * second accept fills only the remaining parts. If the user deleted the Project or archived the
 * Activity after generation, it counts as unknown. Then accept asks for a different one and does
 * not fail on the server.
 */
export function useWorkSuggestionReview(editor: TimeEntryEditor) {
  const host = useWorkSuggestionsHost();
  const registry = use(RegistryContext);
  const toast = useToastManager();
  const writes = useTimeEntryWrites();
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const timeEntries = useWorkspaceAtomSuspense(listTimeEntriesQuery);
  const projectIds = new Set(projects.map(({ id }) => id));

  const activityIds = new Set(
    activities
      .filter(({ archivedAt }) => archivedAt === null)
      .map(({ id }) => id)
  );

  const logged = timeEntries.map(({ startedAt, stoppedAt }) => ({
    start: startedAt.epochMilliseconds,
    end: stoppedAt.epochMilliseconds,
  }));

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

  /** Its Project still exists. If it names an Activity, that Activity is still in use. */
  const isKnown = (suggestion: ReviewedWorkSuggestion) => {
    const { projectId, activityId } = knownClassification(suggestion);

    return (
      projectId !== null &&
      (suggestion.activityId === null || activityId !== null)
    );
  };

  /** The parts of a suggestion that no logged time covers. */
  function unloggedParts(suggestion: ReviewedWorkSuggestion) {
    // A sliver is not an entry, for example a timer that stopped a few seconds after the suggestion
    // ended.
    return subtractIntervals(suggestion, logged).filter(
      ({ start, end }) => end - start >= 60_000
    );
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

    // A different run can have replaced the suggestion, for example when the user regenerated the
    // day.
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
    isWriting: writes.isWriting,
    edit,
    /** Pending suggestions that Accept all can take as they are. The others need a decision. */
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
      for (const suggestion of suggestions) {
        // oxlint-disable-next-line no-await-in-loop -- One write in flight keeps them in order.
        if (!(await acceptUnlogged(day, suggestion))) {
          return;
        }
      }
    },
  };
}
