import type { Client } from "@recount/domain/client";
import type { ImportSource } from "@recount/domain/connector";
import { planImport } from "@recount/domain/import";
import { canAssignClient } from "@recount/domain/project";
import { plural } from "@recount/kernel";
import type {
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
} from "@recount/kernel";
import type { ExternalScope, ImportPreview } from "@recount/protocol/rpc/v1";
import {
  ClientImport,
  ExternalScopeListCredentials,
  ImportSourceCredentials,
} from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/clients.ts";
import {
  listExternalScopesMutation,
  previewImportMutation,
} from "#atoms/imports.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { equalsIgnoreCase } from "#lib/utils/equals-ignore-case.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { importSources } from "../import-sources.ts";
import { AssistantStep } from "./assistant-step.tsx";
import type { ClientChoice } from "./clients-step.tsx";
import { ClientsStep } from "./clients-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { ExternalScopeStep } from "./external-scope-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep } from "./projects-step.tsx";

/** Credentials that reach several external scopes, with the one chosen last. */
interface ExternalScopeConnection {
  readonly credentials: ExternalScopeListCredentials;
  readonly externalScopes: ReadonlyArray<ExternalScope>;
  readonly externalScopeId: ExternalScopeId | null;
}

interface SourcePreview {
  readonly credentials: ImportSourceCredentials;
  readonly preview: ImportPreview;
}

/** A source whose credentials reach one external scope reads it on connect. */
type Connection = ExternalScopeConnection | SourcePreview;

/** The steps after the preview, which all carry the same choices. */
const PreviewStepId = Schema.Literals(["projects", "clients", "confirm"]);

interface PreviewStep {
  readonly id: typeof PreviewStepId.Type;
  readonly connection: Connection;
  readonly sourcePreview: SourcePreview;
}

type ImportStep =
  | {
      readonly id: "intro" | "connect";
      readonly connection: Connection | null;
    }
  | {
      readonly id: "externalScope";
      readonly connection: ExternalScopeConnection;
    }
  | PreviewStep;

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
});

interface ImportAssistantProps {
  source: ImportSource;
}

export function ImportAssistant({ source }: ImportAssistantProps) {
  const importSource = importSources[source];

  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<ImportStep>({
    id: "intro",
    connection: null,
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  const [clientChoices, setClientChoices] = useState<
    ReadonlyMap<ExternalClientId, ClientChoice>
  >(new Map());

  const assignableClients = clients.filter(canAssignClient);

  const importPlan = (preview: ImportPreview) =>
    planImportSelection({
      preview,
      selectedProjectIds,
      clientChoices,
      clients: assignableClients,
    });

  const startProjects = (
    connection: Connection,
    sourcePreview: SourcePreview
  ) => {
    setSelectedProjectIds(unimportedProjectIds(sourcePreview.preview));
    setClientChoices(new Map());
    setStep({ id: "projects", connection, sourcePreview });
  };

  const steps: ReadonlyArray<{
    readonly id: ImportStep["id"];
    readonly label: string;
  }> = [
    { id: "connect", label: "Connect" },
    ...("externalScopeLabel" in importSource
      ? [
          {
            id: "externalScope",
            label: importSource.externalScopeLabel,
          } as const,
        ]
      : []),
    { id: "projects", label: "Projects" },
    ...(importSource.importsClients
      ? [{ id: "clients", label: "Clients" } as const]
      : []),
    { id: "confirm", label: "Confirm" },
  ];

  const stepIndex = steps.findIndex((candidate) => candidate.id === step.id);

  const moveFrom = (current: PreviewStep, offset: 1 | -1) => {
    const id = steps[stepIndex + offset]?.id;

    if (Schema.is(PreviewStepId)(id)) {
      setStep({
        id,
        connection: current.connection,
        sourcePreview: current.sourcePreview,
      });

      return;
    }

    // Before the preview steps comes the step that read the preview.
    if ("externalScopes" in current.connection) {
      setStep({ id: "externalScope", connection: current.connection });

      return;
    }

    setStep({ id: "connect", connection: current.connection });
  };

  return (
    <div {...stylex.props(styles.card)}>
      <ol {...stylex.props(styles.steps)}>
        {steps.map((candidate, index) => (
          <li
            key={candidate.id}
            aria-current={index === stepIndex ? "step" : undefined}
            {...stylex.props(
              styles.step,
              index <= stepIndex && styles.reachedStep
            )}
          >
            {candidate.label}
          </li>
        ))}
      </ol>

      {step.id === "intro" && (
        <IntroStep
          sourceLabel={importSource.label}
          description={importSource.description}
          onContinue={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
        />
      )}

      {step.id === "connect" && (
        <ConnectStep
          source={source}
          connection={step.connection}
          onBack={() => {
            setStep({ id: "intro", connection: step.connection });
          }}
          onConnected={(connection) => {
            if ("externalScopes" in connection) {
              setStep({ id: "externalScope", connection });
            } else {
              startProjects(connection, connection);
            }
          }}
        />
      )}

      {step.id === "externalScope" && (
        <ExternalScopeStep
          sourceLabel={importSource.label}
          scopeLabel={
            importSources[step.connection.credentials.provider]
              .externalScopeLabel
          }
          credentials={step.connection.credentials}
          externalScopes={step.connection.externalScopes}
          externalScopeId={step.connection.externalScopeId}
          onBack={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
          onContinue={(credentials, preview) => {
            startProjects(
              {
                ...step.connection,
                externalScopeId: credentials.externalScopeId,
              },
              { credentials, preview }
            );
          }}
        />
      )}

      {step.id === "projects" && (
        <ProjectsStep
          sourceLabel={importSource.label}
          preview={step.sourcePreview.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            moveFrom(step, -1);
          }}
          onContinue={() => {
            moveFrom(step, 1);
          }}
        />
      )}

      {step.id === "clients" && (
        <ClientsStep
          sourceLabel={importSource.label}
          externalClients={
            importPlan(step.sourcePreview.preview).externalClients
          }
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={() => {
            moveFrom(step, -1);
          }}
          onContinue={() => {
            moveFrom(step, 1);
          }}
        />
      )}

      {step.id === "confirm" && (
        <ConfirmStep
          credentials={step.sourcePreview.credentials}
          selection={importPlan(step.sourcePreview.preview).selection}
          onBack={() => {
            moveFrom(step, -1);
          }}
        />
      )}
    </div>
  );
}

/**
 * Plans the Import of the selected projects. An external client without a
 * choice links to the Client with the same name, or becomes a new Client.
 */
function planImportSelection({
  preview,
  selectedProjectIds,
  clientChoices,
  clients,
}: {
  preview: ImportPreview;
  selectedProjectIds: ReadonlySet<ExternalProjectId>;
  clientChoices: ReadonlyMap<ExternalClientId, ClientChoice>;
  clients: ReadonlyArray<Client>;
}) {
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

function unimportedProjectIds(
  preview: ImportPreview
): ReadonlySet<ExternalProjectId> {
  return new Set(
    preview.projects
      .filter((project) => project.projectId === null)
      .map((project) => project.externalId)
  );
}

interface ConnectStepProps {
  source: ImportSource;
  connection: Connection | null;
  onBack: () => void;
  onConnected: (connection: Connection) => void;
}

function ConnectStep({
  source,
  connection,
  onBack,
  onConnected,
}: ConnectStepProps) {
  const importSource = importSources[source];

  const exitToast = useExitToast();

  const listExternalScopes = useWorkspaceAtomSet(listExternalScopesMutation, {
    mode: "promiseExit",
  });

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = `import-${source}-connect`;

  const secretsSchema = ImportSourceCredentials.cases[source].fields.secrets;

  const defaultValues: Record<string, string> =
    connection === null
      ? Object.fromEntries(
          Object.keys(importSource.secretLabels).map((name) => [name, ""])
        )
      : Object.fromEntries(
          Object.entries(connection.credentials.secrets).map(
            ([name, secret]) => [name, Redacted.value(secret)]
          )
        );

  const connectFailure = {
    failure: `Couldn't connect to ${importSource.label}`,
    errorMessages: {
      BadRequest: `Check the ${importSource.secretsName} and try again.`,
    },
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(secretsSchema),
    },
    onSubmit: async ({ value }) => {
      if ("externalScopeLabel" in importSource) {
        const credentials = await appRuntime.runPromise(
          Schema.decodeUnknownEffect(ExternalScopeListCredentials)({
            provider: source,
            secrets: value,
          })
        );

        const exit = await listExternalScopes({ credentials });

        exitToast(exit, connectFailure);

        if (Exit.isSuccess(exit)) {
          onConnected({
            credentials,
            externalScopes: exit.value,
            externalScopeId: null,
          });
        }

        return;
      }

      const credentials = await appRuntime.runPromise(
        Schema.decodeUnknownEffect(ImportSourceCredentials)({
          provider: source,
          secrets: value,
        })
      );

      const exit = await previewImport({ credentials });

      exitToast(exit, connectFailure);

      if (Exit.isSuccess(exit)) {
        onConnected({ credentials, preview: exit.value });
      }
    },
  });

  const secretLabels = Object.entries(importSource.secretLabels);

  return (
    <form.AppForm>
      <AssistantStep
        title={`Connect ${importSource.label}`}
        description={plural(secretLabels.length, {
          one: `Your ${importSource.label} ${importSource.secretsName} is only used for this import and isn't saved.`,
          other: `Your ${importSource.label} ${importSource.secretsName} are only used for this import and aren't saved.`,
        })}
        actions={
          <>
            <Button variant="ghost" onClick={onBack}>
              Back
            </Button>
            {/* The actions sit outside the form to stay pinned below the scrolling body, so the button submits the form by id. */}
            <form.SubmitButton form={formId}>Continue</form.SubmitButton>
          </>
        }
      >
        <form.Form id={formId}>
          {secretLabels.map(([name, label]) => (
            <form.AppField
              key={name}
              name={name}
              children={(field) => (
                <field.Input
                  label={{ children: label }}
                  input={{ type: "password", autoComplete: "off" }}
                />
              )}
            />
          ))}
        </form.Form>
      </AssistantStep>
    </form.AppForm>
  );
}
