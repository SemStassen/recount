import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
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
} from "./use-command-menu-entries.tsx";

interface ArchivableRecord {
  readonly id: string;
  readonly name: string;
  readonly archivedAt: unknown;
}

interface RecordGroupSpec<Record extends ArchivableRecord> {
  readonly id: string;
  readonly prefix: string;
  readonly label: string;
  readonly permission: WorkspacePermission;
  readonly records: ReadonlyArray<Record>;
  readonly icon: (record: Record) => ReactNode;
  readonly onSelect: (record: Record) => void;
}

function toRecordGroup<Record extends ArchivableRecord>(
  spec: RecordGroupSpec<Record>
): CommandMenuEntryGroup {
  return {
    id: spec.id,
    label: spec.label,
    entries: spec.records.map((record): CommandMenuEntry => {
      const detail = record.archivedAt === null ? undefined : "Archived";

      return {
        kind: "command",
        id: `${spec.prefix}:${record.id}`,
        label: record.name,
        searchText: `${record.name} ${spec.label}${detail === undefined ? "" : ` ${detail}`}`,
        icon: spec.icon(record),
        detail,
        run: () => {
          spec.onSelect(record);
        },
      };
    }),
  };
}

export function useRecordEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);
  const navigate = useNavigate({ from: "/$workspaceSlug" });
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);
  const clients = useWorkspaceQuerySuspense(listClientsQuery);
  const activities = useWorkspaceQuerySuspense(listActivitiesQuery);

  return useMemo(() => {
    const groups: ReadonlyArray<{
      readonly permission: WorkspacePermission;
      readonly group: CommandMenuEntryGroup;
    }> = [
      {
        permission: workspacePagePermissions.projects,
        group: toRecordGroup({
          id: "projects",
          prefix: "project",
          label: "Projects",
          permission: workspacePagePermissions.projects,
          records: projects,
          icon: (project) => <ColorDot color={project.color} />,
          onSelect: (project) => {
            void navigate({
              to: "/$workspaceSlug/projects/$projectId",
              params: (params) => ({ ...params, projectId: project.id }),
            });
          },
        }),
      },
      {
        permission: workspacePagePermissions.clients,
        group: toRecordGroup({
          id: "clients",
          prefix: "client",
          label: "Clients",
          permission: workspacePagePermissions.clients,
          records: clients,
          icon: () => <Icons.UserGroup />,
          onSelect: (client) => {
            void navigate({
              to: "/$workspaceSlug/clients/$clientId",
              params: (params) => ({ ...params, clientId: client.id }),
            });
          },
        }),
      },
      {
        permission: workspacePagePermissions.activities,
        group: toRecordGroup({
          id: "activities",
          prefix: "activity",
          label: "Activities",
          permission: workspacePagePermissions.activities,
          records: activities,
          icon: () => <Icons.Tag />,
          onSelect: (activity) => {
            void navigate({
              to: "/$workspaceSlug/activities/$activityId",
              params: (params) => ({ ...params, activityId: activity.id }),
            });
          },
        }),
      },
    ];

    return groups.flatMap(({ permission, group }) =>
      hasPermission(role, permission) && group.entries.length > 0 ? [group] : []
    );
  }, [role, projects, clients, activities, navigate]);
}
