import { useAtomValue } from "@effect/atom-react";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { Effect } from "effect";
import { useEffect } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { useAppHost } from "#host/app-host.tsx";

import { calendarSelectionAtom } from "../calendar-state.ts";
import { catalogOf } from "./use-work-suggestions.ts";

/**
 * Sends the open Workspace to the host, with the Projects and Activities that suggestions can name
 * and the calendar time zone. Thus background generation and the review reminder use what the user
 * sees.
 */
export function useShareActiveWorkspaceWithHost(workspace: WorkspaceView) {
  const { dailyReview } = useAppHost();
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const activities = useWorkspaceQuerySuspense(listActivitiesQuery);
  const calendarZone = useAtomValue(calendarSelectionAtom).focusedDay.zone;

  useEffect(() => {
    if (dailyReview.kind === "supported") {
      Effect.runFork(
        dailyReview.operations.setActiveWorkspace({
          workspaceId: workspace.id,
          catalog: catalogOf(projects, activities),
          calendarZone,
        })
      );
    }
  }, [dailyReview, workspace.id, projects, activities, calendarZone]);
}
