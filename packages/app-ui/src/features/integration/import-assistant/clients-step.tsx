import type { Client } from "@recount/domain/client";
import { planImport } from "@recount/domain/integrations";
import type {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
} from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ClientImport } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";

import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import { equalsIgnoreCase } from "#lib/utils/equals-ignore-case.ts";

import { AssistantStep, AssistantStepText } from "./assistant-step.tsx";

/**
 * `"new"` creates a Client from the external client. Select compares values by
 * identity, so the choice stays a plain value until it becomes a `ClientImport`.
 */
export type ClientChoice = ClientId | "new";

interface ClientRow {
  readonly externalId: ExternalClientId;
  readonly name: string;
  readonly choice: ClientChoice;
}

const columnHelper = createAppColumnHelper<ClientRow>();

interface ClientsStepProps {
  sourceLabel: string;
  externalClients: ReadonlyArray<ClientRow>;
  clients: ReadonlyArray<Client>;
  onChoiceChange: (externalId: ExternalClientId, choice: ClientChoice) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function ClientsStep({
  sourceLabel,
  externalClients,
  clients,
  onChoiceChange,
  onBack,
  onContinue,
}: ClientsStepProps) {
  const choiceItems: ReadonlyArray<{ value: ClientChoice; label: string }> = [
    { value: "new", label: "New client" },
    ...clients.map((client) => ({
      value: client.id,
      label: client.name,
    })),
  ];

  const columns = columnHelper.columns([
    columnHelper.accessor("name", { header: "Client" }),
    columnHelper.display({
      id: "importAs",
      header: "Import as",
      cell: ({ row }) => (
        <Select
          items={choiceItems}
          value={row.original.choice}
          onValueChange={(value) => {
            if (value !== null) {
              onChoiceChange(row.original.externalId, value);
            }
          }}
        >
          <SelectTrigger aria-label={`Import ${row.original.name} as`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {choiceItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <SelectItemText>{item.label}</SelectItemText>
                <SelectItemIndicator />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ),
    }),
  ]);

  const table = useAppTable(
    {
      columns,
      data: externalClients,
      getRowId: (client) => client.externalId,
    },
    () => null
  );

  return (
    <AssistantStep
      title="Clients"
      description={`Choose a client for each ${sourceLabel} client.`}
      actions={
        <>
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Button onClick={onContinue}>Continue</Button>
        </>
      }
    >
      {externalClients.length === 0 ? (
        <AssistantStepText>
          The selected projects have no new clients.
        </AssistantStepText>
      ) : (
        <table.AppTable>
          <table.Content
            label="Clients"
            columns={`repeat(${columns.length - 1}, 1fr) auto`}
          >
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

interface ClientImportPlanInput {
  preview: ImportPreview;
  selectedProjectIds: ReadonlySet<ExternalProjectId>;
  clientChoices: ReadonlyMap<ExternalClientId, ClientChoice>;
  /** The Clients that can get new Projects. */
  clients: ReadonlyArray<Client>;
}

/**
 * Plans an Import whose projects have clients. An external client without a
 * choice links to the Client with the same name, or becomes a new Client.
 */
export function planClientImport({
  preview,
  selectedProjectIds,
  clientChoices,
  clients,
}: ClientImportPlanInput) {
  const plan = planImport(preview, selectedProjectIds);

  const externalClients = plan.clients.map((client) => ({
    externalId: client.externalId,
    name: client.name,
    choice:
      clientChoices.get(client.externalId) ??
      clients.find((existing) => equalsIgnoreCase(existing.name, client.name))
        ?.id ??
      "new",
  }));

  return {
    externalClients,
    selection: {
      externalProjectIds: plan.projects.map((project) => project.externalId),
      clients: Object.fromEntries(
        externalClients.map((client) => [
          client.externalId,
          client.choice === "new"
            ? ClientImport.cases.Create.make({})
            : ClientImport.cases.Link.make({ clientId: client.choice }),
        ])
      ),
    },
  };
}
