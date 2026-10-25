import { RegistryContext, useAtomValue } from "@effect/atom-react";
import type { Activity } from "@recount/domain/activity";
import type { Project } from "@recount/domain/project";
import { getRouteApi } from "@tanstack/react-router";
import { Effect } from "effect";
import { AsyncResult } from "effect/reactivity";
import { use, useEffect, useRef } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";
import type {
  WorkSuggestionCatalog,
  WorkSuggestionDay,
  WorkSuggestionDayKey,
  WorkSuggestionError,
  WorkSuggestionRequest,
} from "#host/work-suggestions.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";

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

function useWorkSuggestionsHost() {
  const { workSuggestions } = useAppHost();

  if (workSuggestions.kind === "unsupported") {
    throw new Error("Work Suggestions are not supported by this host.");
  }

  return workSuggestions.operations;
}

/** The focused day's stored suggestions, for the current Workspace. */
export function useWorkSuggestionDay() {
  const { focusedDay } = useAtomValue(calendarSelectionAtom);
  const host = useWorkSuggestionsHost();

  const workspaceId = workspaceRoute.useRouteContext({
    select: ({ workspace }) => workspace.id,
  });

  const { start, end } = zonedDayBounds(focusedDay);

  const key: WorkSuggestionDayKey = {
    workspaceId,
    start: start.epochMilliseconds,
    end: end.epochMilliseconds + 1,
  };

  return {
    host,
    key,
    focusedDay,
    dayResult: useAtomValue(workSuggestionDayAtom(host, key)),
  };
}

/**
 * Generate and cancel for `key`; another day's run shows only as busy. Showing a day whose
 * suggestions are not final yet adds what finished since its last run, once per day shown, or
 * once more after a background run that held the host changes the day.
 */
export function useWorkSuggestionGeneration(
  key: WorkSuggestionDayKey,
  day: WorkSuggestionDay | null
) {
  const host = useWorkSuggestionsHost();
  const { dailyReview } = useAppHost();
  const registry = use(RegistryContext);
  const generation = useAtomValue(workSuggestionGenerationAtom);
  const projects = useWorkspaceAtomValue(listProjectsQuery);
  const activities = useWorkspaceAtomValue(listActivitiesQuery);
  const continuedDay = useRef<string | null>(null);
  const calendarZone = useAtomValue(calendarSelectionAtom).focusedDay.zone;

  const catalog = catalogOf(projects, activities);

  // Background generation and the reminder follow the Workspace opened here.
  useEffect(() => {
    const seen = catalogOf(projects, activities);

    if (dailyReview.kind === "supported" && seen !== null) {
      void Effect.runPromiseExit(
        dailyReview.operations.setActiveWorkspace({
          workspaceId: key.workspaceId,
          catalog: seen,
          calendarZone,
        })
      );
    }
  }, [dailyReview, key.workspaceId, projects, activities, calendarZone]);

  const isThisDay =
    generation.kind !== "idle" &&
    generation.key.workspaceId === key.workspaceId &&
    generation.key.start === key.start &&
    generation.key.end === key.end;

  const isBusy =
    generation.kind === "generating" || generation.kind === "cancelling";

  const canGenerate = !isBusy && catalog !== null;

  const generate = async (scope: WorkSuggestionRequest["scope"]) =>
    catalog !== null &&
    (await generateWorkSuggestions(registry, host, {
      scope,
      ...key,
      ...catalog,
    }));

  const dayId = `${key.workspaceId}:${key.start}`;

  useEffect(() => {
    if (
      !canGenerate ||
      day === null ||
      continuedDay.current === dayId ||
      !isUnfinished(day, Date.now())
    ) {
      return;
    }

    continuedDay.current = dayId;

    // When a background run held the host, try again once it changes the day.
    void (async () => {
      if (!(await generate("remaining")) && continuedDay.current === dayId) {
        continuedDay.current = null;
      }
    })();
  });

  let error: string | null = null;

  if (isThisDay && generation.kind === "failed") {
    error = workSuggestionFailureMessages[generation.reason];
  }

  if (isThisDay && generation.kind === "cancelling" && generation.error) {
    error = "Could not cancel suggestion generation. Retry cancellation.";
  }

  return {
    generation: isThisDay ? generation : null,
    isBusyElsewhere: isBusy && !isThisDay,
    canGenerate,
    canCancel:
      isThisDay &&
      (generation.kind === "generating" ||
        (generation.kind === "cancelling" && generation.error !== null)),
    error,
    /** Generates the whole day again, keeping decisions. */
    regenerate: async () => {
      await generate("day");
    },
    cancel: () => {
      void cancelWorkSuggestions(registry, host);
    },
  };
}

/** Today before its first run, or any day a run left work in progress on. */
function isUnfinished(day: WorkSuggestionDay, now: number) {
  return day.generation === null
    ? now >= day.start && now < day.end
    : day.generation.through < day.end;
}

/** What the classifier may choose from: every Project, and Activities still in use. */
function catalogOf(
  projects: AsyncResult.AsyncResult<ReadonlyArray<Project>, unknown>,
  activities: AsyncResult.AsyncResult<ReadonlyArray<Activity>, unknown>
): WorkSuggestionCatalog | null {
  return AsyncResult.isSuccess(projects) && AsyncResult.isSuccess(activities)
    ? {
        projects: projects.value.map(({ id, name }) => ({ id, name })),
        activities: activities.value
          .filter((activity) => activity.archivedAt === null)
          .map(({ id, name }) => ({ id, name })),
      }
    : null;
}

/** Each failure says what happened and what to do about it. */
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
