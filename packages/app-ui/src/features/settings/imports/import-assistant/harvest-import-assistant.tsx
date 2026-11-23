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

const HarvestCredentialsForm =
  ExternalScopeListCredentials.cases.harvest.fields.secrets;

interface HarvestSource {
  readonly credentials: Extract<
    ExternalScopeListCredentials,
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
  const exitToast = useExitToast();

  const listExternalScopes = useWorkspaceAtomSet(listExternalScopesMutation, {
    mode: "promiseExit",
  });

  const formId = "import-harvest-credentials";

  const defaultValues: typeof HarvestCredentialsForm.Encoded = {
    accessToken:
      source === null
        ? ""
        : Redacted.value(source.credentials.secrets.accessToken),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(HarvestCredentialsForm),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(HarvestCredentialsForm)(value)
      );

      const credentials = { provider: "harvest", secrets } as const;

      const exit = await listExternalScopes({ credentials });

      exitToast(exit, {
        failure: "Couldn't read from Harvest",
        errorMessages: {
          "connector/ProviderCredentialsRejectedError":
            "Check the token and try again.",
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
        title="Harvest access token"
        description="Your Harvest personal access token is only used for this import and isn't saved."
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

type HarvestExternalScopePreview = ExternalScopePreview<
  Extract<ImportSourceCredentials, { readonly provider: "harvest" }>
>;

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
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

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
    <ImportAssistantCard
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
    </ImportAssistantCard>
  );
}
