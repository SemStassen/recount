import { RegistryContext } from "@effect/atom-react";
import { useToastManager } from "@recount/ui/toast";
import { DateTime, Effect, Exit, Struct } from "effect";
import { use } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";
import type {
  ReviewedWorkSuggestion,
  WorkSuggestionDay,
  WorkSuggestionDecision,
} from "#host/work-suggestions.ts";

import type { TimeEntryEditor } from "../time-entry-editor/use-time-entry-editor.ts";
import { useTimeEntryWrites } from "../time-entry-editor/use-time-entry-writes.ts";
import type { TimeEntryInterval } from "../time-entry-interval.ts";
import { workSuggestionDayAtom } from "./work-suggestions-state.ts";

const isPending = (suggestion: ReviewedWorkSuggestion) =>
  suggestion.status.kind === "pending";

/**
 * Review steps on a stored day. Accepting writes the Time Entry first and records the decision
 * only after the server confirmed it, so a failed write leaves the suggestion pending. A Project
 * deleted or an Activity archived since generation counts as unknown, so accepting asks for
 * another one instead of failing on the server.
 */
export function useWorkSuggestionReview(editor: TimeEntryEditor) {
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

  // Known: its Project still exists, and its Activity, if it names one, is still in use.
  const isKnown = (suggestion: ReviewedWorkSuggestion) => {
    const { projectId, activityId } = knownClassification(suggestion);

    return (
      projectId !== null &&
      (suggestion.activityId === null || activityId !== null)
    );
  };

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
      (decision.kind !== "accepted" ||
        exit.value.suggestions.some(
          ({ id, status }) =>
            id === decision.suggestionId && status.kind === "accepted"
        ));

    if (!isRecorded) {
      toast.add({
        type: "error",
        title: "Couldn't save your review",
        description:
          decision.kind === "accepted"
            ? "The time entry was saved, but its suggestion is still open. Dismiss it so the time isn't counted twice."
            : "The suggestion is unchanged. Try again.",
      });
    }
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
        ...knownClassification(suggestion),
      },
      () => {
        void record(day, { kind: "accepted", suggestionId: suggestion.id });
      }
    );
  }

  async function acceptAsIs(
    day: WorkSuggestionDay,
    suggestion: ReviewedWorkSuggestion
  ) {
    const isCreated = await writes.create({
      startedAt: DateTime.makeUnsafe(suggestion.start),
      stoppedAt: DateTime.makeUnsafe(suggestion.end),
      ...knownClassification(suggestion),
    });

    if (isCreated) {
      await record(day, { kind: "accepted", suggestionId: suggestion.id });
    }
  }

  return {
    isWriting: writes.isWriting,
    edit,
    /** Accepts a known suggestion as suggested; otherwise opens the draft to pick. */
    accept: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion,
      zone: DateTime.TimeZone
    ) => {
      if (isKnown(suggestion)) {
        await acceptAsIs(day, suggestion);
      } else {
        edit(day, suggestion, zone);
      }
    },
    /**
     * Pending suggestions Accept all can take as suggested. One overlapping a Time Entry would
     * log that time twice, so it waits for its own decision like an unknown one.
     */
    acceptableSuggestions: (
      day: WorkSuggestionDay,
      timeEntries: ReadonlyArray<TimeEntryInterval>
    ) =>
      day.suggestions.filter(
        (suggestion) =>
          isPending(suggestion) &&
          isKnown(suggestion) &&
          !timeEntries.some(
            ({ startedAt, stoppedAt }) =>
              startedAt.epochMilliseconds < suggestion.end &&
              suggestion.start < stoppedAt.epochMilliseconds
          )
      ),
    /** One at a time, so each accepted suggestion is recorded against its own Time Entry. */
    acceptAll: async (
      day: WorkSuggestionDay,
      suggestions: ReadonlyArray<ReviewedWorkSuggestion>
    ) => {
      for (const suggestion of suggestions) {
        // oxlint-disable-next-line no-await-in-loop -- Accepting in order keeps one write in flight.
        await acceptAsIs(day, suggestion);
      }
    },
    dismiss: async (
      day: WorkSuggestionDay,
      suggestion: ReviewedWorkSuggestion
    ) => {
      await record(day, { kind: "dismissed", suggestionId: suggestion.id });
    },
  };
}
