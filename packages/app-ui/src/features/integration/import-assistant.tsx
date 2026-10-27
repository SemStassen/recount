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

type Step = (typeof steps)[number]["id"];

type Preview = typeof ImportPreview.Type;

/** `"new"` creates a Client from the upstream client. */
type ClientChoice = ClientId | "new";

const ConnectSchema = Schema.Struct({
  apiKey: ApiKeyCredentialsValue.fields.apiKey,
});

const normalizeName = (name: string) => name.trim().toLowerCase();

const pluralize = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export function ImportAssistant({
  provider,
  providerLabel,
}: {
  provider: IntegrationProvider;
  providerLabel: string;
}) {
  const navigate = workspaceRoute.useNavigate();
  const toastManager = useToastManager();

  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const applyImport = useWorkspaceAtomSet(applyImportMutation, {
    mode: "promiseExit",
  });

  const [step, setStep] = useState<Step>("connect");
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
    setStep(steps[stepIndex - 1]?.id ?? "connect");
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

      {step === "connect" && (
        <>
          <div {...stylex.props(styles.body)}>
            <StepHeader
              title={`Connect ${providerLabel}`}
              description="Recount uses the API key for this import only. Projects you already imported are skipped."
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
              <ul {...stylex.props(styles.list)}>
                {preview.projects.map((project) => {
                  const isImported = project.projectId !== null;

                  const clientName =
                    project.externalClientId === null
                      ? undefined
                      : externalClientNames.get(project.externalClientId);

                  return (
                    <li key={project.id} {...stylex.props(styles.row)}>
                      <div {...stylex.props(styles.rowText)}>
                        <span {...stylex.props(styles.rowLabel)}>
                          {project.name}
                        </span>
                        {(isImported || clientName !== undefined) && (
                          <span {...stylex.props(styles.description)}>
                            {isImported ? "Already imported" : clientName}
                          </span>
                        )}
                      </div>
                      <Switch
                        aria-label={project.name}
                        checked={
                          isImported || selectedProjectIds.has(project.id)
                        }
                        disabled={isImported}
                        onCheckedChange={(checked) => {
                          const next = new Set(selectedProjectIds);

                          if (checked) {
                            next.add(project.id);
                          } else {
                            next.delete(project.id);
                          }

                          setSelectedProjectIds(next);
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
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
              <ul {...stylex.props(styles.list)}>
                {clientsToMap.map((client) => (
                  <li key={client.id} {...stylex.props(styles.row)}>
                    <span {...stylex.props(styles.rowText, styles.rowLabel)}>
                      {client.name}
                    </span>
                    <Select<ClientChoice>
                      items={clientChoiceItems}
                      value={clientChoice(client)}
                      onValueChange={(value) => {
                        if (value !== null) {
                          setClientChoices(
                            new Map(clientChoices).set(client.id, value)
                          );
                        }
                      }}
                    >
                      <SelectTrigger aria-label={client.name}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {clientChoiceItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            <SelectItemText>{item.label}</SelectItemText>
                            <SelectItemIndicator />
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </li>
                ))}
              </ul>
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
  list: {
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  row: {
    gap: $spacing[4],
    paddingBlock: $spacing[3],
    alignItems: "center",
    display: "flex",
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: { default: 1, ":first-child": 0 },
  },
  rowText: {
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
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
