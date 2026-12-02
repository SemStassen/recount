import { hasPermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceAtomSuspense } from "#atoms/use-workspace-atom.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { workspacePagePermissions } from "#lib/require-workspace-permission.ts";

import type { CommandMenuEntryGroup } from "./use-command-menu-entries.tsx";

export function useRecordEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  return useMemo(() => {
    const groups: Array<CommandMenuEntryGroup> = [];

    if (hasPermission(role, workspacePagePermissions.projects)) {
      groups.push({
        id: "projects",
        label: "Projects",
        items: projects.map((project) => {
          const detail = project.archivedAt === null ? undefined : "Archived";

          return {
            kind: "action" as const,
            id: `project:${project.id}`,
            label: project.name,
            searchText: `${project.name} Projects${detail === undefined ? "" : ` ${detail}`}`,
            icon: <ColorDot color={project.color} />,
            detail,
            run: () => {
              void navigate({
                to: "/$workspaceSlug/projects/$projectId",
                params: (params) => ({ ...params, projectId: project.id }),
              });
            },
          };
        }),
      });
    }

    if (hasPermission(role, workspacePagePermissions.clients)) {
      groups.push({
        id: "clients",
        label: "Clients",
        items: clients.map((client) => {
          const detail = client.archivedAt === null ? undefined : "Archived";

          return {
            kind: "action" as const,
            id: `client:${client.id}`,
            label: client.name,
            searchText: `${client.name} Clients${detail === undefined ? "" : ` ${detail}`}`,
            icon: <Icons.UserGroup />,
            detail,
            run: () => {
              void navigate({
                to: "/$workspaceSlug/clients/$clientId",
                params: (params) => ({ ...params, clientId: client.id }),
              });
            },
          };
        }),
      });
    }

    if (hasPermission(role, workspacePagePermissions.activities)) {
      groups.push({
        id: "activities",
        label: "Activities",
        items: activities.map((activity) => {
          const detail = activity.archivedAt === null ? undefined : "Archived";

          return {
            kind: "action" as const,
            id: `activity:${activity.id}`,
            label: activity.name,
            searchText: `${activity.name} Activities${detail === undefined ? "" : ` ${detail}`}`,
            icon: <Icons.Tag />,
            detail,
            run: () => {
              void navigate({
                to: "/$workspaceSlug/activities/$activityId",
                params: (params) => ({ ...params, activityId: activity.id }),
              });
            },
          };
        }),
      });
    }

    return groups.filter((group) => group.items.length > 0);
  }, [role, projects, clients, activities, navigate]);
}
