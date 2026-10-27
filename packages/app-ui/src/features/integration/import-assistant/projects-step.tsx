import type { ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Switch } from "@recount/ui/switch";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";

import { AssistantStep, AssistantStepText } from "./assistant-step.tsx";

interface ProjectRow {
  readonly id: ExternalProjectId;
  readonly name: string;
  readonly clientName: string | null;
  readonly isImported: boolean;
  readonly isSelected: boolean;
  readonly setSelected: (isSelected: boolean) => void;
}

const columnHelper = createAppColumnHelper<ProjectRow>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", { header: "Project" }),
  columnHelper.accessor("clientName", {
    header: "Client",
    cell: ({ getValue }) => getValue() ?? "—",
  }),
  columnHelper.display({
    id: "import",
    header: "Import",
    cell: ({ row }) =>
      row.original.isImported ? (
        <span {...stylex.props(styles.muted)}>Already imported</span>
      ) : (
        <Switch
          aria-label={`Import ${row.original.name}`}
          checked={row.original.isSelected}
          onCheckedChange={(checked) => {
            row.original.setSelected(checked);
          }}
        />
      ),
  }),
]);

export function ProjectsStep({
  sourceLabel,
  preview,
  selectedProjectIds,
  onSelectedProjectIdsChange,
  onBack,
  onContinue,
}: {
  sourceLabel: string;
  preview: typeof ImportPreview.Type;
  selectedProjectIds: ReadonlySet<ExternalProjectId>;
  onSelectedProjectIdsChange: (ids: ReadonlySet<ExternalProjectId>) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const clientNames = new Map(
    preview.clients.map((client) => [client.id, client.name])
  );

  const table = useAppTable(
    {
      columns,
      data: preview.projects
        .map((project) => ({
          id: project.id,
          name: project.name,
          clientName:
            project.externalClientId === null
              ? null
              : (clientNames.get(project.externalClientId) ?? null),
          isImported: project.projectId !== null,
          isSelected: selectedProjectIds.has(project.id),
          setSelected: (isSelected: boolean) => {
            const next = new Set(selectedProjectIds);

            if (isSelected) {
              next.add(project.id);
            } else {
              next.delete(project.id);
            }

            onSelectedProjectIdsChange(next);
          },
        }))
        .toSorted((a, b) => Number(a.isImported) - Number(b.isImported)),
      getRowId: (project) => project.id,
    },
    () => null
  );

  return (
    <AssistantStep
      title="Projects"
      description={`Choose the active ${sourceLabel} projects to import.`}
      actions={
        <>
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Button disabled={selectedProjectIds.size === 0} onClick={onContinue}>
            Continue
          </Button>
        </>
      }
    >
      {preview.projects.length === 0 ? (
        <AssistantStepText>
          {sourceLabel} has no active projects.
        </AssistantStepText>
      ) : (
        <table.AppTable>
          <table.Content label="Projects" columns="1fr 1fr auto">
            <table.Header />
            <table.Body>
              {() =>
                table
                  .getRowModel()
                  .rows.map((row) => <table.Row key={row.id} row={row} />)
              }
            </table.Body>
          </table.Content>
        </table.AppTable>
      )}
    </AssistantStep>
  );
}

const styles = stylex.create({
  muted: {
    color: $color.mutedForeground,
  },
});
