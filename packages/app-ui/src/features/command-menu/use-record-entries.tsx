import { UpdateActivityCommand } from "@recount/domain/activity";
import { UpdateClientCommand } from "@recount/domain/client";
import { UpdateProjectCommand } from "@recount/domain/project";
import type { WorkspaceId } from "@recount/kernel";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { useNavigate } from "@tanstack/react-router";
import type { UseNavigateResult } from "@tanstack/react-router";
import { Effect } from "effect";
import type { AsyncResult } from "effect/reactivity";
import { Atom } from "effect/reactivity";
import type { ReactNode } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { useActionViewer } from "#hooks/use-action-viewer.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import type { ActionViewer } from "#lib/action.ts";

import type { CommandMenuEntryGroup } from "./use-action-entries.tsx";

interface CommandMenuRecord {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly detail: string | undefined;
  readonly open: (navigate: UseNavigateResult<"/$workspaceSlug">) => void;
}

interface RecordSource<E> {
  readonly group: string;
  readonly isAvailable: (viewer: ActionViewer) => boolean;
  readonly load: (
    get: Atom.AtomContext,
    workspaceId: WorkspaceId
  ) => Effect.Effect<ReadonlyArray<CommandMenuRecord>, E>;
}

const defineRecordSource = <Row, E>(source: {
  readonly group: string;
  readonly isAvailable: (viewer: ActionViewer) => boolean;
  readonly query: (
    workspaceId: WorkspaceId
  ) => Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Row>, E>>;
  readonly toRecord: (row: Row) => CommandMenuRecord;
}): RecordSource<E> => ({
  group: source.group,
  isAvailable: source.isAvailable,
  load: (get, workspaceId) =>
    get
      .result(source.query(workspaceId))
      .pipe(Effect.map((rows) => rows.map(source.toRecord))),
});

const recordSources = [
  defineRecordSource({
    group: "Projects",
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateProjectCommand),
    query: listProjectsQuery,
    toRecord: (project) => ({
      id: `project:${project.id}`,
      label: project.name,
      icon: <ColorDot color={project.color} />,
      detail: project.archivedAt === null ? undefined : "Archived",
      open: (navigate) => {
        void navigate({
          to: "/$workspaceSlug/projects/$projectId",
          params: (params) => ({ ...params, projectId: project.id }),
        });
      },
    }),
  }),
  defineRecordSource({
    group: "Clients",
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateClientCommand),
    query: listClientsQuery,
    toRecord: (client) => ({
      id: `client:${client.id}`,
      label: client.name,
      icon: <Icons.UserGroup />,
      detail: client.archivedAt === null ? undefined : "Archived",
      open: (navigate) => {
        void navigate({
          to: "/$workspaceSlug/clients/$clientId",
          params: (params) => ({ ...params, clientId: client.id }),
        });
      },
    }),
  }),
  defineRecordSource({
    group: "Activities",
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateActivityCommand),
    query: listActivitiesQuery,
    toRecord: (activity) => ({
      id: `activity:${activity.id}`,
      label: activity.name,
      icon: <Icons.Tag />,
      detail: activity.archivedAt === null ? undefined : "Archived",
      open: (navigate) => {
        void navigate({
          to: "/$workspaceSlug/activities/$activityId",
          params: (params) => ({ ...params, activityId: activity.id }),
        });
      },
    }),
  }),
];

// oxlint-disable-next-line recount/no-atom-in-component -- The record sources render icons, so the query that combines them lives beside them.
const recordGroupsQuery = Atom.family((workspaceId: WorkspaceId) =>
  Atom.make(
    Effect.fnUntraced(function* (get) {
      return yield* Effect.forEach(
        recordSources,
        (source) =>
          source
            .load(get, workspaceId)
            .pipe(Effect.map((records) => ({ source, records }))),
        { concurrency: recordSources.length }
      );
    })
  )
);

export function useRecordEntries(): ReadonlyArray<CommandMenuEntryGroup> {
  const viewer = useActionViewer();
  const navigate = useNavigate({ from: "/$workspaceSlug" });

  const groups = useWorkspaceAtomSuspense(recordGroupsQuery);

  return groups.flatMap(({ source, records }) => {
    if (!source.isAvailable(viewer)) {
      return [];
    }

    return [
      {
        value: source.group,
        items: records.map((record) => ({
          id: record.id,
          label: record.label,
          searchText: record.label,
          icon: record.icon,
          detail: record.detail,
          run: () => {
            record.open(navigate);
          },
        })),
      },
    ];
  });
}
