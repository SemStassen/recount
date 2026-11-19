import { useAtomValue } from "@effect/atom-react";
import type { WorkspaceView } from "@recount/protocol/rpc/v1";
import { Effect } from "effect";
import { useEffect } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { useAppHost } from "#host/app-host.tsx";

import { calendarSelectionAtom } from "../calendar-state.ts";
import { catalogOf } from "./use-work-suggestions.ts";

/**
 * Sends the open Workspace to the host, with the Projects and Activities that suggestions can name
 * and the calendar time zone. Thus background generation and the review reminder use what the user
 * sees.
 */
export function useShareActiveWorkspaceWithHost(workspace: WorkspaceView) {
  const { workSuggestions } = useAppHost();
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);
  const calendarZone = useAtomValue(calendarSelectionAtom).focusedDay.zone;

  useEffect(() => {
    if (workSuggestions.kind === "supported") {
      Effect.runFork(
        workSuggestions.operations.setActiveWorkspace({
          workspaceId: workspace.id,
          catalog: catalogOf(projects, activities),
          calendarZone,
        })
      );
    }
  }, [workSuggestions, workspace.id, projects, activities, calendarZone]);
}
