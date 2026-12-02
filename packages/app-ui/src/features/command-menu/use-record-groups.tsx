import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission, WorkspaceRole } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { workspacePagePermissions } from "#lib/workspace-page-permissions.ts";

import type {
  CommandMenuEntry,
  CommandMenuEntryGroup,
} from "./command-menu-entry.tsx";

interface ArchivableRecord {
  readonly id: string;
  readonly name: string;
  readonly archivedAt: unknown;
}

interface RecordGroupSpec<Record extends ArchivableRecord> {
  readonly id: string;
  readonly label: string;
  readonly permission: WorkspacePermission;
  readonly records: ReadonlyArray<Record>;
  readonly icon: (record: Record) => ReactNode;
  readonly open: (record: Record) => void;
}

function toRecordGroups<Record extends ArchivableRecord>(
  role: WorkspaceRole,
  spec: RecordGroupSpec<Record>
): ReadonlyArray<CommandMenuEntryGroup> {
  if (!hasPermission(role, spec.permission) || spec.records.length === 0) {
    return [];
  }

  return [
    {
      id: `records:${spec.id}`,
      label: spec.label,
      items: spec.records.map((record): CommandMenuEntry => {
        const detail = record.archivedAt === null ? undefined : "Archived";

        return {
          kind: "run",
          id: `records:${spec.id}:${record.id}`,
          label: record.name,
          searchText: `${record.name} ${spec.label}${detail === undefined ? "" : ` ${detail}`}`,
          icon: spec.icon(record),
          detail,
          run: () => {
            spec.open(record);
          },
        };
      }),
    },
  ];
}

export function useRecordGroups(): ReadonlyArray<CommandMenuEntryGroup> {
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const clients = useWorkspaceQuerySuspense(listClientsQuery);
  const activities = useWorkspaceQuerySuspense(listActivitiesQuery);

  return useMemo(
    () => [
      ...toRecordGroups(role, {
        id: "projects",
        label: "Projects",
        permission: workspacePagePermissions.projects,
        records: projects,
        icon: (project) => <ColorDot color={project.color} />,
        open: (project) => {
          void navigate({
            to: "/$workspaceSlug/projects/$projectId",
            params: (params) => ({ ...params, projectId: project.id }),
          });
        },
      }),
      ...toRecordGroups(role, {
        id: "clients",
        label: "Clients",
        permission: workspacePagePermissions.clients,
        records: clients,
        icon: () => <Icons.UserGroup />,
        open: (client) => {
          void navigate({
            to: "/$workspaceSlug/clients/$clientId",
            params: (params) => ({ ...params, clientId: client.id }),
          });
        },
      }),
      ...toRecordGroups(role, {
        id: "activities",
        label: "Activities",
        permission: workspacePagePermissions.activities,
        records: activities,
        icon: () => <Icons.Tag />,
        open: (activity) => {
          void navigate({
            to: "/$workspaceSlug/activities/$activityId",
            params: (params) => ({ ...params, activityId: activity.id }),
          });
        },
      }),
    ],
    [role, projects, clients, activities, navigate]
  );
}
