import { useAtomSet, useAtomValue } from "@effect/atom-react";
import type { HexColor } from "@recount/kernel";
import { DateTime, Effect, Exit, Schedule } from "effect";
import { AsyncResult, Atom } from "effect/unstable/reactivity";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomValue } from "#atoms/workspace-scope.tsx";
import { useAppPlatform } from "#platform/app-platform.tsx";
import type {
  WorkSuggestionResult,
  WorkSuggestionProgress,
  WorkSuggestions,
} from "#platform/work-suggestions.ts";

import { selectedCalendarDayZonedAtom } from "../calendar/calendar-state.ts";

/** The controls and calendar lane share the current run and suggestions. */
const workSuggestionsAtom = Atom.family(
  (_scope: {
    readonly host: WorkSuggestions | null;
    readonly start: number;
    readonly end: number;
  }) =>
    Atom.make<{
      runId: string | null;
      result: WorkSuggestionResult | null;
    }>({ runId: null, result: null }).pipe(Atom.setIdleTTL(0))
);

/** Coordinates generation; the caller owns review UI and editor state. */
export function useWorkSuggestions() {
  const day = useAtomValue(selectedCalendarDayZonedAtom);
  const { workSuggestions } = useAppPlatform();
  const projects = useWorkspaceAtomValue(listProjectsQuery);
  const activities = useWorkspaceAtomValue(listActivitiesQuery);

  const host =
    workSuggestions.kind === "supported" ? workSuggestions.operations : null;

  const dayStart = DateTime.startOf(day, "day");

  const start = DateTime.toEpochMillis(dayStart);
  // Calendar addition preserves 23/25-hour DST day boundaries.
  const end = DateTime.toEpochMillis(DateTime.add(dayStart, { days: 1 }));
  const stateAtom = workSuggestionsAtom({ host, start, end });
  const { runId, result } = useAtomValue(stateAtom);
  const setState = useAtomSet(stateAtom);

  const generate = async (
    onProgress?: (progress: WorkSuggestionProgress) => void
  ) => {
    if (
      !host ||
      runId !== null ||
      !AsyncResult.isSuccess(projects) ||
      !AsyncResult.isSuccess(activities)
    ) {
      return null;
    }

    const id = crypto.randomUUID();
    setState((current) => ({ ...current, runId: id }));

    const request = {
      runId: id,
      start,
      end,
      projects: projects.value.map((project) => ({
        id: project.id,
        name: project.name,
      })),
      activities: activities.value
        .filter((activity) => activity.archivedAt === null)
        .map((activity) => ({ id: activity.id, name: activity.name })),
    };

    const exit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        if (onProgress) {
          yield* host.progress(id).pipe(
            Effect.tap((progress) =>
              Effect.sync(() => {
                if (progress.runId === id) {
                  onProgress(progress);
                }
              })
            ),
            Effect.ignore,
            Effect.repeat(Schedule.spaced("1 second")),
            Effect.forkScoped
          );
        }

        return yield* host.generate(request);
      }).pipe(Effect.scoped)
    );

    setState((current) =>
      current.runId === id
        ? {
            runId: null,
            result: Exit.isSuccess(exit) ? exit.value : current.result,
          }
        : current
    );

    return exit;
  };

  return {
    supported: host !== null,
    result,
    isGenerating: runId !== null,
    canGenerate:
      host !== null &&
      runId === null &&
      AsyncResult.isSuccess(projects) &&
      AsyncResult.isSuccess(activities),
    day,
    projectsById: new Map<string, { name: string; color: HexColor }>(
      AsyncResult.getOrElse(projects, () => []).map((project) => [
        project.id,
        { name: project.name, color: project.color },
      ])
    ),
    generate,
    cancel: () => {
      if (host && runId !== null) {
        setState((current) => ({ ...current, runId: null }));
        void Effect.runPromiseExit(host.cancel(runId));
      }
    },
  };
}
