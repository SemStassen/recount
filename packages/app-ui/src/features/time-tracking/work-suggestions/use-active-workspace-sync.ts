import { useAtomValue } from "@effect/atom-react";
import type { Workspace } from "@recount/domain/workspace";
import { Effect } from "effect";
import { useEffect } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";

import { calendarSelectionAtom } from "../calendar/calendar-state.ts";
import { catalogOf } from "./use-work-suggestions.ts";

/**
 * Hands the open Workspace to the host, with what suggestions may name and the calendar's zone,
 * so background generation and the review reminder work on what the user sees.
 */
export function useActiveWorkspaceSync(workspace: Workspace) {
  const { workSuggestions } = useAppHost();
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const calendarZone = useAtomValue(calendarSelectionAtom).focusedDay.zone;

  useEffect(() => {
    if (workSuggestions.kind === "supported") {
      void Effect.runPromiseExit(
        workSuggestions.operations.setActiveWorkspace({
          workspaceId: workspace.id,
          catalog: catalogOf(projects, activities),
          calendarZone,
        })
      );
    }
  }, [workSuggestions, workspace.id, projects, activities, calendarZone]);
}
