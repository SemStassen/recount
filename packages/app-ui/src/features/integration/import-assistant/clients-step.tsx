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

interface ClientChoiceItem {
  readonly value: ClientChoice;
  readonly label: string;
}

interface ClientRow {
  readonly id: ExternalClientId;
  readonly name: string;
  readonly choice: ClientChoice;
  readonly choiceItems: ReadonlyArray<ClientChoiceItem>;
  readonly setChoice: (choice: ClientChoice) => void;
}

const columnHelper = createAppColumnHelper<ClientRow>();

const columns = columnHelper.columns([
  columnHelper.accessor("name", { header: "Client" }),
  columnHelper.display({
    id: "importAs",
    header: "Import as",
    cell: ({ row }) => (
      <Select<ClientChoice>
        items={row.original.choiceItems}
        value={row.original.choice}
        onValueChange={(value) => {
          if (value !== null) {
            row.original.setChoice(value);
          }
        }}
      >
        <SelectTrigger aria-label={`Import ${row.original.name} as`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {row.original.choiceItems.map((item) => (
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

export function ClientsStep({
  sourceLabel,
  clients,
  choiceItems,
  onChoiceChange,
  onBack,
  onContinue,
}: {
  sourceLabel: string;
  clients: ReadonlyArray<{
    id: ExternalClientId;
    name: string;
    choice: ClientChoice;
  }>;
  choiceItems: ReadonlyArray<ClientChoiceItem>;
  onChoiceChange: (id: ExternalClientId, choice: ClientChoice) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const table = useAppTable(
    {
      columns,
      data: clients.map((client) => ({
        ...client,
        choiceItems,
        setChoice: (choice: ClientChoice) => {
          onChoiceChange(client.id, choice);
        },
      })),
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
