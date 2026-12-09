import type {
  ExternalScope,
  UnscopedImportCredentials,
} from "@recount/domain/connector";
import { TogglCredentials } from "@recount/domain/connector";
import type { ImportPreview } from "@recount/domain/import";
import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect, Redacted } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/client.ts";
import { listExternalScopesRequest } from "#atoms/import.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { ImportAssistantLayout } from "./import-assistant-layout.tsx";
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

const TogglCredentialsForm = TogglCredentials.fields.secrets;

interface TogglSource {
  readonly credentials: Extract<
    UnscopedImportCredentials,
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
  const formId = "import-toggl-credentials";

  const form = useWorkspaceForm({
    formId,
    schema: TogglCredentialsForm,
    defaultValues: {
      apiKey:
        source === null
          ? ""
          : Redacted.value(source.credentials.secrets.apiKey),
    },
    onSubmit: Effect.fnUntraced(function* ({ value: secrets }) {
      const externalScopes = yield* withExitToast(
        listExternalScopesRequest({
          credentials: { provider: "toggl", secrets },
        }),
        {
          failure: "Couldn't read from Toggl",
          errorMessages: {
            "connector/ProviderCredentialsRejectedError":
              "Check the API token and try again.",
          },
        }
      );

      onSourceRead({
        credentials: { provider: "toggl", secrets },
        externalScopes,
      });
    }),
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title="Toggl API token"
        description="Your Toggl API token is only used for this import and isn't saved."
        actions={
          <>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  variant="ghost"
                  disabled={isSubmitting}
                  onClick={onBack}
                >
                  Back
                </Button>
              )}
            </form.Subscribe>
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

type TogglExternalScopePreview = ExternalScopePreview<TogglCredentials>;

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
  const clients = useWorkspaceQuerySuspense(listClientsQuery);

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
    <ImportAssistantLayout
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
    </ImportAssistantLayout>
  );
}
