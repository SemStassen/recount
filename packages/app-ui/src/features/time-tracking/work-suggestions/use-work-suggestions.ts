import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";
import { use, useEffect } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";
import type { WorkSuggestionError } from "#host/work-suggestions.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";

import { calendarSelectionAtom } from "../calendar/calendar-state.ts";
import {
  cancelWorkSuggestions,
  clearWorkSuggestions,
  generateWorkSuggestions,
  workSuggestionsAtom,
} from "./work-suggestions-state.ts";

/** Controls generate and cancel requests, clearing the list when their scope changes. */
export function useWorkSuggestionActions() {
  const { focusedDay, view } = useAtomValue(calendarSelectionAtom);

  const { workSuggestions } = useAppHost();
  const { start, end } = zonedDayBounds(focusedDay);
  const startMillis = start.epochMilliseconds;
  const endMillis = end.epochMilliseconds + 1;
  const zone = DateTime.zoneToString(start.zone);

  const host =
    workSuggestions.kind === "supported" ? workSuggestions.operations : null;

  const registry = use(RegistryContext);

  useEffect(
    () => () => {
      if (host !== null) {
        clearWorkSuggestions(registry, host);
      }
    },
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Scope changes must clear suggestions even when cleanup does not read the scope.
    [registry, host, startMillis, endMillis, zone, view]
  );

  const { generation } = useAtomValue(workSuggestionsAtom);
  const isGenerating = generation.kind === "generating";
  const isCancelling = generation.kind === "cancelling";
  let error: string | null = null;

  if (generation.kind === "failed") {
    error = workSuggestionFailureMessages[generation.reason];
  }

  if (generation.kind === "cancelling" && generation.error !== null) {
    error = "Could not cancel suggestion generation. Retry cancellation.";
  }

  const projects = useWorkspaceAtomValue(listProjectsQuery);
  const activities = useWorkspaceAtomValue(listActivitiesQuery);

  const generate = async () => {
    if (
      host === null ||
      view !== "day" ||
      !AsyncResult.isSuccess(projects) ||
      !AsyncResult.isSuccess(activities)
    ) {
      return;
    }

    await generateWorkSuggestions(registry, host, {
      start: startMillis,
      end: endMillis,
      projects: projects.value.map((project) => ({
        id: project.id,
        name: project.name,
      })),
      activities: activities.value
        .filter((activity) => activity.archivedAt === null)
        .map((activity) => ({ id: activity.id, name: activity.name })),
    });
  };

  return {
    isGenerating,
    isCancelling,
    progress: generation.kind === "generating" ? generation.progress : null,
    canCancel: isGenerating || (isCancelling && generation.error !== null),
    error,
    canGenerate:
      host !== null &&
      view === "day" &&
      !isGenerating &&
      !isCancelling &&
      AsyncResult.isSuccess(projects) &&
      AsyncResult.isSuccess(activities),
    generate,
    cancel: () => {
      if (host !== null) {
        void cancelWorkSuggestions(registry, host);
      }
    },
  };
}

const workSuggestionFailureMessages: Record<
  WorkSuggestionError["reason"],
  string
> = {
  unavailable: "Work suggestions are unavailable on this device.",
  historyUnavailable:
    "Recorded activity is unavailable. Check the local recorder and try again.",
  evidenceChanged: "Recorded activity changed during generation. Try again.",
  limitExceeded: "There is too much activity to process for this day.",
  invalidResult: "Suggestions could not be validated. Try again.",
  cancelled: "Suggestion generation was cancelled.",
  busy: "Another suggestion run is still finishing. Try again shortly.",
  failed: "Could not generate suggestions. Try again.",
};
