import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type {
  ImportPreview,
  ImportSourceCredentials,
  ExternalScope,
} from "@recount/protocol/rpc";
import { ExternalScopeListCredentials } from "@recount/protocol/rpc";
import { Button } from "@recount/ui/button";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/client.ts";
import { listExternalScopesMutation } from "#atoms/import.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/use-workspace-atom.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { ImportAssistantCard } from "./import-assistant-card.tsx";
import { ImportAssistantStep } from "./import-assistant-step.tsx";
import type { ClientChoice } from "./import-clients-step.tsx";
import { ImportClientsStep, planClientImport } from "./import-clients-step.tsx";
import { ImportConfirmStep } from "./import-confirm-step.tsx";
import type { ExternalScopePreview } from "./import-external-scope-step.tsx";
import { ImportExternalScopeStep } from "./import-external-scope-step.tsx";
import { ImportIntroStep } from "./import-intro-step.tsx";
import {
  ImportProjectsStep,
  unimportedProjectIds,
} from "./import-projects-step.tsx";

const TogglCredentialsForm =
  ExternalScopeListCredentials.cases.toggl.fields.secrets;

interface TogglSource {
  readonly credentials: Extract<
    ExternalScopeListCredentials,
    { readonly provider: "toggl" }
  >;
  readonly externalScopes: ReadonlyArray<ExternalScope>;
}

interface TogglCredentialsStepProps {
  source: TogglSource | null;
  onBack: () => void;
  onSourceRead: (source: TogglSource) => void;
}

function TogglCredentialsStep({
  source,
  onBack,
  onSourceRead,
}: TogglCredentialsStepProps) {
  const exitToast = useExitToast();

  const listExternalScopes = useWorkspaceAtomSet(listExternalScopesMutation, {
    mode: "promiseExit",
  });

  const formId = "import-toggl-credentials";

  const defaultValues: typeof TogglCredentialsForm.Encoded = {
    apiKey:
      source === null ? "" : Redacted.value(source.credentials.secrets.apiKey),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(TogglCredentialsForm),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(TogglCredentialsForm)(value)
      );

      const credentials = { provider: "toggl", secrets } as const;

      const exit = await listExternalScopes({ credentials });

      exitToast(exit, {
        failure: "Couldn't read from Toggl",
        errorMessages: {
          "connector/ProviderCredentialsRejectedError":
            "Check the API token and try again.",
        },
      });

      if (Exit.isSuccess(exit)) {
        onSourceRead({ credentials, externalScopes: exit.value });
      }
    },
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title="Toggl API token"
        description="Your Toggl API token is only used for this import and isn't saved."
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
          <form.AppField
            name="apiKey"
            children={(field) => (
              <field.Input
                label={{ children: "API token" }}
                input={{ type: "password", autoComplete: "off" }}
              />
            )}
          />
        </form.Form>
      </ImportAssistantStep>
    </form.AppForm>
  );
}

type TogglExternalScopePreview = ExternalScopePreview<
  Extract<ImportSourceCredentials, { readonly provider: "toggl" }>
>;

type TogglStep =
  | {
      readonly id: "intro" | "credentials";
      readonly source: TogglSource | null;
    }
  | {
      readonly id: "externalScope";
      readonly source: TogglSource;
      readonly externalScopePreview: TogglExternalScopePreview | null;
    }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly source: TogglSource;
      readonly externalScopePreview: TogglExternalScopePreview;
    };

export function TogglImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const [step, setStep] = useState<TogglStep>({
    id: "intro",
    source: null,
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  const [clientChoices, setClientChoices] = useState<
    ReadonlyMap<ExternalClientId, ClientChoice>
  >(new Map());

  const assignableClients = clients.filter(canAssignClient);

  const importPlan = (preview: ImportPreview) =>
    planClientImport({
      preview,
      selectedProjectIds,
      clientChoices,
      clients: assignableClients,
    });

  return (
    <ImportAssistantCard
      steps={[
        { id: "credentials", label: "API token" },
        { id: "externalScope", label: "Workspace" },
        { id: "projects", label: "Projects" },
        { id: "clients", label: "Clients" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <ImportIntroStep
          sourceLabel="Toggl"
          description="Enter your Toggl API token, pick the projects you want, and match their clients to yours. Nothing changes in Toggl."
          onContinue={() => {
            setStep({ id: "credentials", source: step.source });
          }}
        />
      )}

      {step.id === "credentials" && (
        <TogglCredentialsStep
          source={step.source}
          onBack={() => {
            setStep({ id: "intro", source: step.source });
          }}
          onSourceRead={(source) => {
            setStep({
              id: "externalScope",
              source,
              externalScopePreview: null,
            });
          }}
        />
      )}

      {step.id === "externalScope" && (
        <ImportExternalScopeStep
          sourceLabel="Toggl"
          scopeLabel="Workspace"
          externalScopes={step.source.externalScopes}
          externalScopeId={
            step.externalScopePreview?.credentials.externalScopeId ?? null
          }
          credentialsFor={(externalScopeId) => ({
            ...step.source.credentials,
            externalScopeId,
          })}
          onBack={() => {
            setStep({ id: "credentials", source: step.source });
          }}
          onContinue={(externalScopePreview) => {
            setSelectedProjectIds(
              unimportedProjectIds(externalScopePreview.preview)
            );
            setClientChoices(new Map());
            setStep({
              id: "projects",
              source: step.source,
              externalScopePreview,
            });
          }}
        />
      )}

      {step.id === "projects" && (
        <ImportProjectsStep
          sourceLabel="Toggl"
          preview={step.externalScopePreview.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({
              id: "externalScope",
              source: step.source,
              externalScopePreview: step.externalScopePreview,
            });
          }}
          onContinue={() => {
            setStep({
              id: "clients",
              source: step.source,
              externalScopePreview: step.externalScopePreview,
            });
          }}
        />
      )}

      {step.id === "clients" && (
        <ImportClientsStep
          sourceLabel="Toggl"
          externalClients={
            importPlan(step.externalScopePreview.preview).externalClients
          }
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={() => {
            setStep({
              id: "projects",
              source: step.source,
              externalScopePreview: step.externalScopePreview,
            });
          }}
          onContinue={() => {
            setStep({
              id: "confirm",
              source: step.source,
              externalScopePreview: step.externalScopePreview,
            });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ImportConfirmStep
          credentials={step.externalScopePreview.credentials}
          selection={importPlan(step.externalScopePreview.preview).selection}
          onBack={() => {
            setStep({
              id: "clients",
              source: step.source,
              externalScopePreview: step.externalScopePreview,
            });
          }}
        />
      )}
    </ImportAssistantCard>
  );
}
