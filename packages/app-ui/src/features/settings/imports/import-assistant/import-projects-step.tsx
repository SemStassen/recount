import type { ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Switch } from "@recount/ui/switch";
import { $color } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";

import {
  ImportAssistantStep,
  AssistantStepText,
} from "./import-assistant-step.tsx";

interface ImportProjectsStepProps {
  sourceLabel: string;
  preview: ImportPreview;
  selectedProjectIds: ReadonlySet<ExternalProjectId>;
  onSelectedProjectIdsChange: (ids: ReadonlySet<ExternalProjectId>) => void;
  onBack: () => void;
  onContinue: () => void;
}

interface ProjectRow {
  readonly externalId: ExternalProjectId;
  readonly name: string;
  readonly clientName: string | null;
  readonly isImported: boolean;
}

const columnHelper = createAppColumnHelper<ProjectRow>();

const styles = stylex.create({
  muted: {
    color: $color.mutedForeground,
  },
});

export function ImportProjectsStep({
  sourceLabel,
  preview,
  selectedProjectIds,
  onSelectedProjectIdsChange,
  onBack,
  onContinue,
}: ImportProjectsStepProps) {
  const setSelected = (externalId: ExternalProjectId, isSelected: boolean) => {
    const next = new Set(selectedProjectIds);

    if (isSelected) {
      next.add(externalId);
    } else {
      next.delete(externalId);
    }

    onSelectedProjectIdsChange(next);
  };

  const hasClients = preview.projects.some(
    (project) => project.externalClientId !== null
  );

  const columns = columnHelper.columns([
    columnHelper.accessor("name", { header: "Project" }),
    ...(hasClients
      ? [
          columnHelper.accessor("clientName", {
            header: "Client",
            cell: ({ getValue }) => getValue() ?? "—",
          }),
        ]
      : []),
    columnHelper.display({
      id: "import",
      header: "Import",
      cell: ({ row }) =>
        row.original.isImported ? (
          <span {...stylex.props(styles.muted)}>Already imported</span>
        ) : (
          <Switch
            aria-label={`Import ${row.original.name}`}
            checked={selectedProjectIds.has(row.original.externalId)}
            onCheckedChange={(checked) => {
              setSelected(row.original.externalId, checked);
            }}
          />
        ),
    }),
  ]);

  const table = useAppTable(
    {
      columns,
      data: preview.projects
        .map((project) => ({
          externalId: project.externalId,
          name: project.name,
          clientName:
            preview.clients.find(
              (client) => client.externalId === project.externalClientId
            )?.name ?? null,
          isImported: project.projectId !== null,
        }))
        .toSorted((a, b) => Number(a.isImported) - Number(b.isImported)),
      getRowId: (project) => project.externalId,
    },
    () => null
  );

  return (
    <ImportAssistantStep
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
          <table.Content
            label="Projects"
            columns={`repeat(${columns.length - 1}, 1fr) auto`}
          >
            <table.Header />
            <table.Body rows={() => table.getRowModel().rows}>
              {(row) => <table.Row key={row.id} row={row} />}
            </table.Body>
          </table.Content>
        </table.AppTable>
      )}
    </ImportAssistantStep>
  );
}

/** The projects an Import can still copy. The assistant selects them all once the credentials are accepted. */
export function unimportedProjectIds(
  preview: ImportPreview
): ReadonlySet<ExternalProjectId> {
  return new Set(
    preview.projects
      .filter((project) => project.projectId === null)
      .map((project) => project.externalId)
  );
}
