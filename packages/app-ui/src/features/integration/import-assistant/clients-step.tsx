import type { Client } from "@recount/domain/client";
import type { ClientId, ExternalClientId } from "@recount/kernel";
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

import { AssistantStep, AssistantStepText } from "./assistant-step.tsx";

/** `"new"` creates a Client from the upstream client. */
export type ClientChoice = ClientId | "new";

interface ClientRow {
  readonly id: ExternalClientId;
  readonly name: string;
  readonly choice: ClientChoice;
}

const columnHelper = createAppColumnHelper<ClientRow>();

interface ClientsStepProps {
  sourceLabel: string;
  clients: ReadonlyArray<ClientRow>;
  existingClients: ReadonlyArray<Client>;
  onChoiceChange: (id: ExternalClientId, choice: ClientChoice) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function ClientsStep({
  sourceLabel,
  clients,
  existingClients,
  onChoiceChange,
  onBack,
  onContinue,
}: ClientsStepProps) {
  const choiceItems: ReadonlyArray<{ value: ClientChoice; label: string }> = [
    { value: "new", label: "New client" },
    ...existingClients.map((client) => ({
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
        <Select<ClientChoice>
          items={choiceItems}
          value={row.original.choice}
          onValueChange={(value) => {
            if (value !== null) {
              onChoiceChange(row.original.id, value);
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
      data: clients,
      getRowId: (client) => client.id,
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
      {clients.length === 0 ? (
        <AssistantStepText>
          The selected projects have no new clients.
        </AssistantStepText>
      ) : (
        <table.AppTable>
          <table.Content label="Clients" columns="1fr auto">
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
