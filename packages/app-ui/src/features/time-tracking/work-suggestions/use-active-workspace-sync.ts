import { useAtomValue } from "@effect/atom-react";
import { Effect } from "effect";
import { useEffect } from "react";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import type { WorkspaceView } from "#atoms/workspaces.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { useAppHost } from "#host/app-host.tsx";

import { calendarSelectionAtom } from "../calendar/calendar-state.ts";
import { catalogOf } from "./use-work-suggestions.ts";

/**
 * Sends the open Workspace to the host, with the Projects and Activities that suggestions can name
 * and the calendar time zone. Thus background generation and the review reminder use what the user
 * sees.
 */
export function useActiveWorkspaceSync(workspace: WorkspaceView) {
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
