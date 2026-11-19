import { UpdateActivityCommand } from "@recount/domain/activity";
import { UpdateClientCommand } from "@recount/domain/client";
import { UpdateProjectCommand } from "@recount/domain/project";
import type { WorkspaceId } from "@recount/kernel";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";
import { Effect, Option } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import type { ReactNode } from "react";

import { listActivitiesQuery } from "#atoms/activity.ts";
import { listClientsQuery } from "#atoms/client.ts";
import { listProjectsQuery } from "#atoms/project.ts";
import { ColorDot } from "#components/color-dot.tsx";
import { useActionContext } from "#hooks/use-action-context.ts";
import { useWorkspaceAtomValue } from "#hooks/use-workspace-atom.ts";
import type { ActionContext, ActionViewer } from "#lib/action.ts";

import type { CommandMenuEntryGroup } from "./use-action-entries.tsx";

interface CommandMenuRecord {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly detail: string | undefined;
  readonly open: (context: ActionContext) => void;
}

interface RecordSource {
  readonly group: string;
  readonly isAvailable: (viewer: ActionViewer) => boolean;
  readonly load: (
    get: Atom.AtomContext,
    workspaceId: WorkspaceId
  ) => Effect.Effect<ReadonlyArray<CommandMenuRecord>>;
}

const defineRecordSource = <Row, E>(source: {
  readonly group: string;
  readonly isAvailable: (viewer: ActionViewer) => boolean;
  readonly query: (
    workspaceId: WorkspaceId
  ) => Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Row>, E>>;
  readonly toRecord: (row: Row) => CommandMenuRecord;
}): RecordSource => ({
  group: source.group,
  isAvailable: source.isAvailable,
  load: (get, workspaceId) =>
    get.result(source.query(workspaceId)).pipe(
      Effect.map((rows) => rows.map(source.toRecord)),
      Effect.orElseSucceed(() => [])
    ),
});

const recordSources: ReadonlyArray<RecordSource> = [
  defineRecordSource({
    group: "Projects",
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateProjectCommand),
    query: listProjectsQuery,
    toRecord: (project) => ({
      id: `project:${project.id}`,
      label: project.name,
      icon: <ColorDot color={project.color} />,
      detail: project.archivedAt === null ? undefined : "Archived",
      open: ({ navigate }) => {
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
      open: ({ navigate }) => {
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
      open: ({ navigate }) => {
        void navigate({
          to: "/$workspaceSlug/activities/$activityId",
          params: (params) => ({ ...params, activityId: activity.id }),
        });
      },
    }),
  }),
];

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
  const context = useActionContext();

  const groups = Option.getOrElse(
    AsyncResult.value(useWorkspaceAtomValue(recordGroupsQuery)),
    () => []
  );

  return groups.flatMap(({ source, records }) => {
    if (!source.isAvailable(context)) {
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
            record.open(context);
          },
        })),
      },
    ];
  });
}
