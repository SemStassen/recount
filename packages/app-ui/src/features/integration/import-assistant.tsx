import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import type {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  IntegrationProvider,
} from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ClientImportChoice } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { Switch } from "@recount/ui/switch";
import { useToastManager } from "@recount/ui/toast";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Exit, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/clients.ts";
import {
  applyImportMutation,
  previewImportMutation,
} from "#atoms/integrations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { createAppColumnHelper, useAppTable } from "#components/app-table.tsx";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

const steps = [
  { id: "connect", label: "Connect" },
  { id: "projects", label: "Projects" },
  { id: "clients", label: "Clients" },
  { id: "confirm", label: "Confirm" },
] as const;

/** The intro comes before the numbered steps, so the stepper leaves it out. */
type Step = "intro" | (typeof steps)[number]["id"];

type Preview = typeof ImportPreview.Type;

/** `"new"` creates a Client from the upstream client. */
type ClientChoice = ClientId | "new";

const ConnectSchema = Schema.Struct({
  apiKey: ApiKeyCredentialsValue.fields.apiKey,
});

interface ProjectRow {
  readonly id: ExternalProjectId;
  readonly name: string;
  readonly clientName: string | null;
  readonly isImported: boolean;
  readonly isSelected: boolean;
  readonly setSelected: (isSelected: boolean) => void;
}

const projectColumnHelper = createAppColumnHelper<ProjectRow>();

const projectColumns = projectColumnHelper.columns([
  projectColumnHelper.accessor("name", { header: "Project" }),
  projectColumnHelper.accessor("clientName", {
    header: "Client",
    cell: ({ getValue }) => getValue() ?? "—",
  }),
  projectColumnHelper.display({
    id: "import",
    header: "Import",
    cell: ({ row }) =>
      row.original.isImported ? (
        <span {...stylex.props(styles.description)}>Already imported</span>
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

interface ClientRow {
  readonly id: ExternalClientId;
  readonly name: string;
  readonly choice: ClientChoice;
  readonly choiceItems: ReadonlyArray<{ value: ClientChoice; label: string }>;
  readonly setChoice: (choice: ClientChoice) => void;
}

const clientColumnHelper = createAppColumnHelper<ClientRow>();

const clientColumns = clientColumnHelper.columns([
  clientColumnHelper.accessor("name", { header: "Client" }),
  clientColumnHelper.display({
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

const normalizeName = (name: string) => name.trim().toLowerCase();

const pluralize = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export const ImportSource = Schema.Literals(["float"]);

export type ImportSource = typeof ImportSource.Type;

export const importSources = {
  float: { label: "Float", description: "Import projects and clients." },
} satisfies Record<ImportSource, { label: string; description: string }>;

export function ImportAssistant({ source }: { source: ImportSource }) {
  // Each import source is an Integration Provider with its own API.
  const provider: IntegrationProvider = source;
  const providerLabel = importSources[source].label;

  const navigate = workspaceRoute.useNavigate();
  const toastManager = useToastManager();

  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const applyImport = useWorkspaceAtomSet(applyImportMutation, {
    mode: "promiseExit",
  });

  const [step, setStep] = useState<Step>("intro");
  const [isImporting, setIsImporting] = useState(false);
  // The API key stays in memory for this import only.
  const [apiKey, setApiKey] = useState("");

  const [preview, setPreview] = useState<Preview>({
    clients: [],
    projects: [],
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  const [clientChoices, setClientChoices] = useState<
    ReadonlyMap<ExternalClientId, ClientChoice>
  >(new Map());

  const assignableClients = clients.filter(
    (client) => client.archivedAt === null
  );

  const clientChoiceItems: ReadonlyArray<{
    value: ClientChoice;
    label: string;
  }> = [
    { value: "new", label: "New client" },
    ...assignableClients.map((client) => ({
      value: client.id,
      label: client.name,
    })),
  ];

  const externalClientNames = new Map(
    preview.clients.map((client) => [client.id, client.name])
  );

  const projectsToImport = preview.projects.filter(
    (project) =>
      project.projectId === null && selectedProjectIds.has(project.id)
  );

  const clientsToMap = preview.clients.filter(
    (client) =>
      client.clientId === null &&
      projectsToImport.some((project) => project.externalClientId === client.id)
  );

  const clientChoice = (client: Preview["clients"][number]) =>
    clientChoices.get(client.id) ??
    assignableClients.find(
      (existing) => normalizeName(existing.name) === normalizeName(client.name)
    )?.id ??
    "new";

  const projectsTable = useAppTable(
    {
      columns: projectColumns,
      data: preview.projects
        .map((project) => ({
          id: project.id,
          name: project.name,
          clientName:
            project.externalClientId === null
              ? null
              : (externalClientNames.get(project.externalClientId) ?? null),
          isImported: project.projectId !== null,
          isSelected: selectedProjectIds.has(project.id),
          setSelected: (isSelected: boolean) => {
            const next = new Set(selectedProjectIds);

            if (isSelected) {
              next.add(project.id);
            } else {
              next.delete(project.id);
            }

            setSelectedProjectIds(next);
          },
        }))
        .toSorted((a, b) => Number(a.isImported) - Number(b.isImported)),
      getRowId: (project) => project.id,
    },
    () => null
  );

  const clientsTable = useAppTable(
    {
      columns: clientColumns,
      data: clientsToMap.map((client) => ({
        id: client.id,
        name: client.name,
        choice: clientChoice(client),
        choiceItems: clientChoiceItems,
        setChoice: (choice: ClientChoice) => {
          setClientChoices(new Map(clientChoices).set(client.id, choice));
        },
      })),
      getRowId: (client) => client.id,
    },
    () => null
  );

  const newClientCount = clientsToMap.filter(
    (client) => clientChoice(client) === "new"
  ).length;

  const connectFormId = `import-${provider}-connect`;

  const connectForm = useAppForm({
    formId: connectFormId,
    defaultValues: { apiKey } satisfies typeof ConnectSchema.Encoded,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectSchema)(value)
      );

      const exit = await previewImport({
        provider,
        credentials: { apiKey: input.apiKey },
      });

      Exit.match(exit, {
        onSuccess: (loaded) => {
          setApiKey(input.apiKey);
          setPreview(loaded);
          setSelectedProjectIds(
            new Set(
              loaded.projects
                .filter((project) => project.projectId === null)
                .map((project) => project.id)
            )
          );
          setClientChoices(new Map());
          setStep("projects");
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: `Couldn't connect to ${providerLabel}`,
            description: failureMessage(cause, {
              BadRequest: "Check the API key and try again.",
            }),
          });
        },
      });
    },
  });

  const handleImport = async () => {
    setIsImporting(true);

    const exit = await applyImport({
      provider,
      credentials: { apiKey },
      plan: {
        externalProjectIds: projectsToImport.map((project) => project.id),
        clients: clientsToMap.map((client) => {
          const choice = clientChoice(client);

          return {
            externalClientId: client.id,
            choice:
              choice === "new"
                ? ClientImportChoice.cases.Create.make({})
                : ClientImportChoice.cases.Link.make({ clientId: choice }),
          };
        }),
      },
    });

    setIsImporting(false);

    Exit.match(exit, {
      onSuccess: (result) => {
        toastManager.add({
          type: "success",
          title: `Imported ${pluralize(result.imported, "project")}`,
        });
        void navigate({ to: "/$workspaceSlug/projects" });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't import",
          description: failureMessage(cause, {}),
        });
      },
    });
  };

  const stepIndex = steps.findIndex((candidate) => candidate.id === step);

  const goBack = () => {
    setStep(steps[stepIndex - 1]?.id ?? "intro");
  };

  const goForward = () => {
    setStep(steps[stepIndex + 1]?.id ?? "confirm");
  };

  return (
    <div {...stylex.props(styles.card)}>
      <ol {...stylex.props(styles.steps)}>
        {steps.map((candidate, index) => (
          <li
            key={candidate.id}
            aria-current={candidate.id === step ? "step" : undefined}
            {...stylex.props(
              styles.step,
              index <= stepIndex && styles.reachedStep
            )}
          >
            {candidate.label}
          </li>
        ))}
      </ol>

      {step === "intro" && (
        <>
          <div {...stylex.props(styles.body)}>
            <StepHeader
              title={`Bring your ${providerLabel} work into Recount`}
              description={`Connect ${providerLabel}, pick the projects you want, and match their clients to yours. Nothing changes in ${providerLabel}.`}
            />
            <p {...stylex.props(styles.description)}>
              Import again any time: projects that are already here are skipped.
            </p>
          </div>
          <div {...stylex.props(styles.footer)}>
            <Button onClick={goForward}>Continue</Button>
          </div>
        </>
      )}

      {step === "connect" && (
        <>
          <div {...stylex.props(styles.body)}>
            <StepHeader
              title={`Connect ${providerLabel}`}
              description={`Your ${providerLabel} API key is only used for this import and isn't saved.`}
            />
            <Form
              id={connectFormId}
              onSubmit={(e) => {
                e.preventDefault();
                void connectForm.handleSubmit();
              }}
            >
              <connectForm.AppField
                name="apiKey"
                children={(field) => (
                  <field.Input
                    label={{ children: "API key" }}
                    input={{ type: "password", autoComplete: "off" }}
                  />
                )}
              />
            </Form>
          </div>
          <div {...stylex.props(styles.footer)}>
            <Button variant="ghost" onClick={goBack}>
              Back
            </Button>
            <connectForm.AppForm>
              {/* The card's fixed height needs the footer outside the form, so the button submits it by id. */}
              <connectForm.SubmitButton form={connectFormId}>
                Continue
              </connectForm.SubmitButton>
            </connectForm.AppForm>
          </div>
        </>
      )}

      {step === "projects" && (
        <>
          <div {...stylex.props(styles.body)}>
            <StepHeader
              title="Projects"
              description={`Choose the active ${providerLabel} projects to import.`}
            />
            {preview.projects.length === 0 ? (
              <p {...stylex.props(styles.description)}>
                {providerLabel} has no active projects.
              </p>
            ) : (
              <projectsTable.AppTable>
                <projectsTable.Content label="Projects" columns="1fr 1fr auto">
                  <projectsTable.Header />
                  <projectsTable.Body>
                    {() =>
                      projectsTable
                        .getRowModel()
                        .rows.map((row) => (
                          <projectsTable.Row key={row.id} row={row} />
                        ))
                    }
                  </projectsTable.Body>
                </projectsTable.Content>
              </projectsTable.AppTable>
            )}
          </div>
          <div {...stylex.props(styles.footer)}>
            <Button variant="ghost" onClick={goBack}>
              Back
            </Button>
            <Button
              disabled={projectsToImport.length === 0}
              onClick={goForward}
            >
              Continue
            </Button>
          </div>
        </>
      )}

      {step === "clients" && (
        <>
          <div {...stylex.props(styles.body)}>
            <StepHeader
              title="Clients"
              description={`Choose a client for each ${providerLabel} client.`}
            />
            {clientsToMap.length === 0 ? (
              <p {...stylex.props(styles.description)}>
                The selected projects have no new clients.
              </p>
            ) : (
              <clientsTable.AppTable>
                <clientsTable.Content label="Clients" columns="1fr auto">
                  <clientsTable.Header />
                  <clientsTable.Body>
                    {() =>
                      clientsTable
                        .getRowModel()
                        .rows.map((row) => (
                          <clientsTable.Row key={row.id} row={row} />
                        ))
                    }
                  </clientsTable.Body>
                </clientsTable.Content>
              </clientsTable.AppTable>
            )}
          </div>
          <div {...stylex.props(styles.footer)}>
            <Button variant="ghost" onClick={goBack}>
              Back
            </Button>
            <Button onClick={goForward}>Continue</Button>
          </div>
        </>
      )}

      {step === "confirm" && (
        <>
          <div {...stylex.props(styles.body)}>
            <StepHeader
              title="Confirm"
              description={
                newClientCount === 0
                  ? `Import ${pluralize(projectsToImport.length, "project")}.`
                  : `Import ${pluralize(projectsToImport.length, "project")} and create ${pluralize(newClientCount, "client")}.`
              }
            />
          </div>
          <div {...stylex.props(styles.footer)}>
            <Button variant="ghost" disabled={isImporting} onClick={goBack}>
              Back
            </Button>
            <Button
              disabled={isImporting}
              aria-busy={isImporting}
              onClick={() => {
                void handleImport();
              }}
            >
              {isImporting ? "Importing..." : "Import"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function StepHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header {...stylex.props(styles.header)}>
      <h2 {...stylex.props(styles.title)}>{title}</h2>
      <p {...stylex.props(styles.description)}>{description}</p>
    </header>
  );
}

const styles = stylex.create({
  card: {
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
    height: "32rem",
  },
  steps: {
    margin: 0,
    padding: $spacing[4],
    gap: $spacing[4],
    listStyle: "none",
    display: "flex",
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
  },
  step: {
    color: $color.mutedForeground,
    flexBasis: 0,
    flexGrow: 1,
    fontSize: $fontSize.sm,
    paddingBlockStart: $spacing[2],
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 2,
  },
  reachedStep: {
    color: $color.foreground,
    borderTopColor: $color.foreground,
  },
  body: {
    padding: $spacing[4],
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
  },
  header: {
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
  },
  title: {
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
    lineHeight: 1.4,
  },
  description: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    lineHeight: 1.5,
  },
  footer: {
    padding: $spacing[4],
    gap: $spacing[2],
    display: "flex",
    justifyContent: "flex-end",
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
  },
});
