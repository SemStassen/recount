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
interface ExternalScopeList {
  readonly credentials: ExternalScopeListCredentials;
  readonly externalScopes: ReadonlyArray<ExternalScope>;
  readonly externalScopeId: ExternalScopeId | null;
}

interface SourcePreview {
  readonly credentials: ImportSourceCredentials;
  readonly preview: ImportPreview;
}

/** A source whose credentials reach one external scope reads it as soon as the credentials are accepted. */
type SourceRead = ExternalScopeList | SourcePreview;

/** The steps after the preview, which all carry the same choices. */
const PreviewStepId = Schema.Literals(["projects", "clients", "confirm"]);

interface PreviewStep {
  readonly id: typeof PreviewStepId.Type;
  readonly sourceRead: SourceRead;
  readonly sourcePreview: SourcePreview;
}

type ImportStep =
  | {
      readonly id: "intro" | "credentials";
      readonly sourceRead: SourceRead | null;
    }
  | {
      readonly id: "externalScope";
      readonly sourceRead: ExternalScopeList;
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
    sourceRead: null,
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
    sourceRead: SourceRead,
    sourcePreview: SourcePreview
  ) => {
    setSelectedProjectIds(unimportedProjectIds(sourcePreview.preview));
    setClientChoices(new Map());
    setStep({ id: "projects", sourceRead, sourcePreview });
  };

  const steps: Array<{ id: ImportStep["id"]; label: string }> = [
    { id: "credentials", label: importSource.credentials.stepLabel },
  ];

  if (importSource.externalScope !== null) {
    steps.push({
      id: "externalScope",
      label: importSource.externalScope.label,
    });
  }

  steps.push({ id: "projects", label: "Projects" });

  if (importSource.clients) {
    steps.push({ id: "clients", label: "Clients" });
  }

  steps.push({ id: "confirm", label: "Confirm" });

  const stepIndex = steps.findIndex((candidate) => candidate.id === step.id);

  const moveFrom = (current: PreviewStep, offset: 1 | -1) => {
    const id = steps[stepIndex + offset]?.id;

    if (Schema.is(PreviewStepId)(id)) {
      setStep({
        id,
        sourceRead: current.sourceRead,
        sourcePreview: current.sourcePreview,
      });

      return;
    }

    // Before the preview steps comes the step that read the preview.
    if ("externalScopes" in current.sourceRead) {
      setStep({ id: "externalScope", sourceRead: current.sourceRead });

      return;
    }

    setStep({ id: "credentials", sourceRead: current.sourceRead });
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
          description={importSource.intro}
          onContinue={() => {
            setStep({ id: "credentials", sourceRead: step.sourceRead });
          }}
        />
      )}

      {step.id === "credentials" && (
        <CredentialsStep
          source={source}
          sourceRead={step.sourceRead}
          onBack={() => {
            setStep({ id: "intro", sourceRead: step.sourceRead });
          }}
          onSourceRead={(sourceRead) => {
            if ("externalScopes" in sourceRead) {
              setStep({ id: "externalScope", sourceRead });
            } else {
              startProjects(sourceRead, sourceRead);
            }
          }}
        />
      )}

      {step.id === "externalScope" && (
        <ExternalScopeStep
          sourceLabel={importSource.label}
          scopeLabel={
            importSources[step.sourceRead.credentials.provider].externalScope
              .label
          }
          credentials={step.sourceRead.credentials}
          externalScopes={step.sourceRead.externalScopes}
          externalScopeId={step.sourceRead.externalScopeId}
          onBack={() => {
            setStep({ id: "credentials", sourceRead: step.sourceRead });
          }}
          onContinue={(credentials, preview) => {
            startProjects(
              {
                ...step.sourceRead,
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

interface CredentialsStepProps {
  source: ImportSource;
  sourceRead: SourceRead | null;
  onBack: () => void;
  onSourceRead: (sourceRead: SourceRead) => void;
}

function CredentialsStep({
  source,
  sourceRead,
  onBack,
  onSourceRead,
}: CredentialsStepProps) {
  const importSource = importSources[source];

  const exitToast = useExitToast();

  const listExternalScopes = useWorkspaceAtomSet(listExternalScopesMutation, {
    mode: "promiseExit",
  });

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = `import-${source}-credentials`;

  const secretsSchema = ImportSourceCredentials.cases[source].fields.secrets;

  const defaultValues: Record<string, string> =
    sourceRead === null
      ? Object.fromEntries(
          Object.keys(importSource.credentials.fields).map((name) => [name, ""])
        )
      : Object.fromEntries(
          Object.entries(sourceRead.credentials.secrets).map(
            ([name, secret]) => [name, Redacted.value(secret)]
          )
        );

  const readFailure = {
    failure: `Couldn't read from ${importSource.label}`,
    errorMessages: {
      BadRequest: `Check the ${importSource.credentials.secretsName} and try again.`,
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
      if (importSource.externalScope !== null) {
        const credentials = await appRuntime.runPromise(
          Schema.decodeUnknownEffect(ExternalScopeListCredentials)({
            provider: source,
            secrets: value,
          })
        );

        const exit = await listExternalScopes({ credentials });

        exitToast(exit, readFailure);

        if (Exit.isSuccess(exit)) {
          onSourceRead({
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

      exitToast(exit, readFailure);

      if (Exit.isSuccess(exit)) {
        onSourceRead({ credentials, preview: exit.value });
      }
    },
  });

  const fields = Object.entries(importSource.credentials.fields);

  return (
    <form.AppForm>
      <AssistantStep
        title={importSource.credentials.title}
        description={plural(fields.length, {
          one: `Your ${importSource.label} ${importSource.credentials.secretsName} is only used for this import and isn't saved.`,
          other: `Your ${importSource.label} ${importSource.credentials.secretsName} are only used for this import and aren't saved.`,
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
          {fields.map(([name, label]) => (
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
