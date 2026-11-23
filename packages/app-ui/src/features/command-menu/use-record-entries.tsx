import { hasPermission } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";

import type { CommandMenuEntryGroup } from "./use-action-entries.tsx";

export function useRecordEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);
  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const activities = useWorkspaceAtomSuspense(listActivitiesQuery);

  const groups: Array<CommandMenuEntryGroup> = [];

  if (hasPermission(role, "manageProjects")) {
    groups.push({
      id: "projects",
      label: "Projects",
      items: projects.map((project) => ({
        id: `project:${project.id}`,
        label: project.name,
        searchText: project.name,
        icon: <ColorDot color={project.color} />,
        detail: project.archivedAt === null ? undefined : "Archived",
        run: () => {
          void navigate({
            to: "/$workspaceSlug/projects/$projectId",
            params: (params) => ({ ...params, projectId: project.id }),
          });
        },
      })),
    });
  }

  if (hasPermission(role, "manageClients")) {
    groups.push({
      id: "clients",
      label: "Clients",
      items: clients.map((client) => ({
        id: `client:${client.id}`,
        label: client.name,
        searchText: client.name,
        icon: <Icons.UserGroup />,
        detail: client.archivedAt === null ? undefined : "Archived",
        run: () => {
          void navigate({
            to: "/$workspaceSlug/clients/$clientId",
            params: (params) => ({ ...params, clientId: client.id }),
          });
        },
      })),
    });
  }

  if (hasPermission(role, "manageActivities")) {
    groups.push({
      id: "activities",
      label: "Activities",
      items: activities.map((activity) => ({
        id: `activity:${activity.id}`,
        label: activity.name,
        searchText: activity.name,
        icon: <Icons.Tag />,
        detail: activity.archivedAt === null ? undefined : "Archived",
        run: () => {
          void navigate({
            to: "/$workspaceSlug/activities/$activityId",
            params: (params) => ({ ...params, activityId: activity.id }),
          });
        },
      })),
    });
  }

  return groups;
}
