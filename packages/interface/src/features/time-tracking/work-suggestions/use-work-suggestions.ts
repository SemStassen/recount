import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { DateTime } from "effect";
import { AsyncResult } from "effect/reactivity";
import { use, useEffect } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";
import { useAppPlatform } from "#platform/app-platform.tsx";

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

  const { workSuggestions } = useAppPlatform();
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

  const { runId } = useAtomValue(workSuggestionsAtom);
  const isGenerating = runId !== null;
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
    canGenerate:
      host !== null &&
      view === "day" &&
      !isGenerating &&
      AsyncResult.isSuccess(projects) &&
      AsyncResult.isSuccess(activities),
    generate,
    cancel: () => {
      if (host !== null) {
        cancelWorkSuggestions(registry, host);
      }
    },
  };
}
