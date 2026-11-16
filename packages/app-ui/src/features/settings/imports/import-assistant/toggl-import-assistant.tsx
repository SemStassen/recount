import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type {
  ImportPreview,
  ImportSourceCredentials,
  ExternalScope,
} from "@recount/protocol/rpc/v1";
import { ExternalScopeListCredentials } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/clients.ts";
import { listExternalScopesMutation } from "#atoms/imports.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantCard } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import type { ClientChoice } from "./clients-step.tsx";
import { ClientsStep, planClientImport } from "./clients-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import type { ExternalScopePreview } from "./external-scope-step.tsx";
import { ExternalScopeStep } from "./external-scope-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep, unimportedProjectIds } from "./projects-step.tsx";

interface TogglSource {
  readonly credentials: Extract<
    ExternalScopeListCredentials,
    { readonly provider: "toggl" }
  >;
  readonly externalScopes: ReadonlyArray<ExternalScope>;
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

  // The credentials stay in memory for this import only.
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
    <AssistantCard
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
        <IntroStep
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
        <ExternalScopeStep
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
        <ProjectsStep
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
        <ClientsStep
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
        <ConfirmStep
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
    </AssistantCard>
  );
}

const TogglCredentialsForm =
  ExternalScopeListCredentials.cases.toggl.fields.secrets;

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
        errorMessages: { BadRequest: "Check the API token and try again." },
      });

      if (Exit.isSuccess(exit)) {
        onSourceRead({ credentials, externalScopes: exit.value });
      }
    },
  });

  return (
    <form.AppForm>
      <AssistantStep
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
      </AssistantStep>
    </form.AppForm>
  );
}
