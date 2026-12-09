import type {
  ExternalScope,
  UnscopedImportCredentials,
} from "@recount/domain/connector";
import { HarvestCredentials } from "@recount/domain/connector";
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

const HarvestCredentialsForm = HarvestCredentials.fields.secrets;

interface HarvestSource {
  readonly credentials: Extract<
    UnscopedImportCredentials,
    { readonly provider: "harvest" }
  >;
  readonly externalScopes: ReadonlyArray<ExternalScope>;
}

interface HarvestCredentialsStepProps {
  source: HarvestSource | null;
  onBack: () => void;
  onSourceRead: (source: HarvestSource) => void;
}

function HarvestCredentialsStep({
  source,
  onBack,
  onSourceRead,
}: HarvestCredentialsStepProps) {
  const formId = "import-harvest-credentials";

  const form = useWorkspaceForm({
    formId,
    schema: HarvestCredentialsForm,
    defaultValues: {
      accessToken:
        source === null
          ? ""
          : Redacted.value(source.credentials.secrets.accessToken),
    },
    onSubmit: Effect.fnUntraced(function* ({ value: secrets }) {
      const externalScopes = yield* withExitToast(
        listExternalScopesRequest({
          credentials: { provider: "harvest", secrets },
        }),
        {
          failure: "Couldn't read from Harvest",
          errorMessages: {
            "connector/ProviderCredentialsRejectedError":
              "Check the token and try again.",
          },
        }
      );

      onSourceRead({
        credentials: { provider: "harvest", secrets },
        externalScopes,
      });
    }),
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title="Harvest access token"
        description="Your Harvest personal access token is only used for this import and isn't saved."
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
            name="accessToken"
            children={(field) => (
              <field.Input
                label={{ children: "Personal access token" }}
                input={{ type: "password", autoComplete: "off" }}
              />
            )}
          />
        </form.Form>
      </ImportAssistantStep>
    </form.AppForm>
  );
}

type HarvestExternalScopePreview = ExternalScopePreview<HarvestCredentials>;

type HarvestStep =
  | {
      readonly id: "intro" | "credentials";
      readonly source: HarvestSource | null;
    }
  | {
      readonly id: "externalScope";
      readonly source: HarvestSource;
      readonly externalScope: HarvestExternalScopePreview | null;
    }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly source: HarvestSource;
      readonly externalScope: HarvestExternalScopePreview;
    };

export function HarvestImportAssistant() {
  const clients = useWorkspaceQuerySuspense(listClientsQuery);

  const [step, setStep] = useState<HarvestStep>({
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
        { id: "credentials", label: "Access token" },
        { id: "externalScope", label: "Account" },
        { id: "projects", label: "Projects" },
        { id: "clients", label: "Clients" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <ImportIntroStep
          sourceLabel="Harvest"
          description="Enter your Harvest personal access token, pick the projects you want, and match their clients to yours. Nothing changes in Harvest."
          onContinue={() => {
            setStep({ id: "credentials", source: step.source });
          }}
        />
      )}

      {step.id === "credentials" && (
        <HarvestCredentialsStep
          source={step.source}
          onBack={() => {
            setStep({ id: "intro", source: step.source });
          }}
          onSourceRead={(source) => {
            setStep({ id: "externalScope", source, externalScope: null });
          }}
        />
      )}

      {step.id === "externalScope" && (
        <ImportExternalScopeStep
          sourceLabel="Harvest"
          scopeLabel="Account"
          externalScopes={step.source.externalScopes}
          externalScopeId={
            step.externalScope?.credentials.externalScopeId ?? null
          }
          credentialsFor={(externalScopeId) => ({
            ...step.source.credentials,
            externalScopeId,
          })}
          onBack={() => {
            setStep({ id: "credentials", source: step.source });
          }}
          onContinue={(externalScope) => {
            setSelectedProjectIds(unimportedProjectIds(externalScope.preview));
            setClientChoices(new Map());
            setStep({
              id: "projects",
              source: step.source,
              externalScope,
            });
          }}
        />
      )}

      {step.id === "projects" && (
        <ImportProjectsStep
          sourceLabel="Harvest"
          preview={step.externalScope.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({
              id: "externalScope",
              source: step.source,
              externalScope: step.externalScope,
            });
          }}
          onContinue={() => {
            setStep({
              id: "clients",
              source: step.source,
              externalScope: step.externalScope,
            });
          }}
        />
      )}

      {step.id === "clients" && (
        <ImportClientsStep
          sourceLabel="Harvest"
          externalClients={
            importPlan(step.externalScope.preview).externalClients
          }
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={() => {
            setStep({
              id: "projects",
              source: step.source,
              externalScope: step.externalScope,
            });
          }}
          onContinue={() => {
            setStep({
              id: "confirm",
              source: step.source,
              externalScope: step.externalScope,
            });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ImportConfirmStep
          credentials={step.externalScope.credentials}
          selection={importPlan(step.externalScope.preview).selection}
          onBack={() => {
            setStep({
              id: "clients",
              source: step.source,
              externalScope: step.externalScope,
            });
          }}
        />
      )}
    </ImportAssistantLayout>
  );
}
