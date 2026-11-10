import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { Activity } from "@recount/domain/activity";
import type { Project } from "@recount/domain/project";
import {
  canAssignActivity,
  canAssignProject,
} from "@recount/domain/time-tracking";
import { getRouteApi } from "@tanstack/react-router";
import { use } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";
import { workSuggestionDayRange } from "#host/work-suggestions.ts";
import type {
  WorkSuggestionCatalog,
  WorkSuggestionDayRange,
  WorkSuggestionError,
} from "#host/work-suggestions.ts";

import { calendarSelectionAtom } from "../calendar/calendar-state.ts";
import {
  cancelWorkSuggestions,
  generateWorkSuggestions,
  workSuggestionDayAtom,
  workSuggestionGenerationAtom,
} from "./work-suggestions-state.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

export function useWorkSuggestionsHost() {
  const { workSuggestions } = useAppHost();

  if (workSuggestions.kind === "unsupported") {
    throw new Error("Work Suggestions are not supported by this host.");
  }

  return workSuggestions.operations;
}

export function useWorkSuggestionDay() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const host = useWorkSuggestionsHost();

  const workspaceId = workspaceRoute.useRouteContext({
    select: (context) => context.workspaceId,
  });

  const dayRange = workSuggestionDayRange(workspaceId, focusedDay);

  return {
    host,
    dayRange,
    focusedDay,
    dayResult: useAtomValue(workSuggestionDayAtom(host, dayRange)),
  };
}

const workSuggestionFailureMessages: Record<
  WorkSuggestionError["reason"],
  string
> = {
  unavailable:
    "This Mac can't run Apple Intelligence, which suggestions need. You can still add time entries by hand.",
  appleIntelligenceOff:
    "Turn on Apple Intelligence in System Settings, then generate again.",
  modelNotReady:
    "Apple Intelligence is still getting ready on this Mac. Try again in a few minutes.",
  historyUnavailable:
    "Recorded activity is unavailable. Check Screen Capture in Settings › Recorder, then try again.",
  evidenceChanged:
    "Recorded activity changed while it was being read. Generate again.",
  limitExceeded:
    "This day has more recorded activity than suggestions can process at once.",
  invalidResult:
    "The suggestions could not be checked, so none were kept. Generate again.",
  cancelled: "Suggestion generation was cancelled.",
  busy: "Another suggestion run is still finishing. Try again shortly.",
  failed:
    "Could not generate suggestions. Generate again; if it keeps failing, restart Recount.",
};

/** Generate and cancel for `dayRange`. A run for a different day shows only as busy. */
export function useWorkSuggestionGeneration(dayRange: WorkSuggestionDayRange) {
  const host = useWorkSuggestionsHost();
  const registry = use(RegistryContext);
  const generation = useAtomValue(workSuggestionGenerationAtom);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  const isThisDay =
    generation.kind !== "idle" &&
    generation.dayRange.workspaceId === dayRange.workspaceId &&
    generation.dayRange.start === dayRange.start &&
    generation.dayRange.end === dayRange.end;

  const isBusy =
    generation.kind === "generating" || generation.kind === "cancelling";

  let error: string | null = null;

  if (isThisDay && generation.kind === "failed") {
    error = workSuggestionFailureMessages[generation.reason];
  }

  return {
    generation: isThisDay ? generation : null,
    isBusyElsewhere: isBusy && !isThisDay,
    canGenerate: !isBusy,
    canCancel: isThisDay && generation.kind === "generating",
    error,
    /** Generates the whole day again, keeping decisions. */
    regenerate: async () => {
      await generateWorkSuggestions(registry, host, {
        scope: "day",
        ...dayRange,
        ...catalogOf(projects, activities),
      });
    },
    cancel: () => {
      void cancelWorkSuggestions(registry, host);
    },
  };
}

export function catalogOf(
  projects: ReadonlyArray<Project>,
  activities: ReadonlyArray<Activity>
): WorkSuggestionCatalog {
  return {
    projects: projects.flatMap((project) =>
      canAssignProject(project) ? [{ id: project.id, name: project.name }] : []
    ),
    activities: activities.flatMap((activity) =>
      canAssignActivity(activity)
        ? [{ id: activity.id, name: activity.name }]
        : []
    ),
  };
}
