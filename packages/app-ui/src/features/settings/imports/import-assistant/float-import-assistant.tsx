import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ImportSourceCredentials } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/client.ts";
import { previewImportMutation } from "#atoms/import.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { ImportAssistantCard } from "./import-assistant-card.tsx";
import { ImportAssistantStep } from "./import-assistant-step.tsx";
import type { ClientChoice } from "./import-clients-step.tsx";
import { ImportClientsStep, planClientImport } from "./import-clients-step.tsx";
import { ImportConfirmStep } from "./import-confirm-step.tsx";
import { ImportIntroStep } from "./import-intro-step.tsx";
import {
  ImportProjectsStep,
  unimportedProjectIds,
} from "./import-projects-step.tsx";

const FloatCredentialsForm = ImportSourceCredentials.cases.float.fields.secrets;

interface FloatSource {
  readonly credentials: Extract<
    ImportSourceCredentials,
    { readonly provider: "float" }
  >;
  readonly preview: ImportPreview;
}

interface FloatCredentialsStepProps {
  source: FloatSource | null;
  onBack: () => void;
  onSourceRead: (source: FloatSource) => void;
}

function FloatCredentialsStep({
  source,
  onBack,
  onSourceRead,
}: FloatCredentialsStepProps) {
  const exitToast = useExitToast();

  const workspaceId = useWorkspaceId();
  const runEffect = useRunEffect();

  const formId = "import-float-credentials";

  const defaultValues: typeof FloatCredentialsForm.Encoded = {
    apiKey:
      source === null ? "" : Redacted.value(source.credentials.secrets.apiKey),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(FloatCredentialsForm),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(FloatCredentialsForm)(value)
      );

      const credentials = { provider: "float", secrets } as const;

      const exit = await runEffect(
        previewImportMutation(workspaceId, { credentials })
      );

      exitToast(exit, {
        failure: "Couldn't read from Float",
        errorMessages: { BadRequest: "Check the API key and try again." },
      });

      if (Exit.isSuccess(exit)) {
        onSourceRead({ credentials, preview: exit.value });
      }
    },
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title="Float API key"
        description="Your Float API key is only used for this import and isn't saved."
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
                label={{ children: "API key" }}
                input={{ type: "password", autoComplete: "off" }}
              />
            )}
          />
        </form.Form>
      </ImportAssistantStep>
    </form.AppForm>
  );
}

type FloatStep =
  | {
      readonly id: "intro" | "credentials";
      readonly source: FloatSource | null;
    }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly source: FloatSource;
    };

export function FloatImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const [step, setStep] = useState<FloatStep>({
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
        { id: "credentials", label: "API key" },
        { id: "projects", label: "Projects" },
        { id: "clients", label: "Clients" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <ImportIntroStep
          sourceLabel="Float"
          description="Enter your Float API key, pick the projects you want, and match their clients to yours. Nothing changes in Float."
          onContinue={() => {
            setStep({ id: "credentials", source: step.source });
          }}
        />
      )}

      {step.id === "credentials" && (
        <FloatCredentialsStep
          source={step.source}
          onBack={() => {
            setStep({ id: "intro", source: step.source });
          }}
          onSourceRead={(source) => {
            setSelectedProjectIds(unimportedProjectIds(source.preview));
            setClientChoices(new Map());
            setStep({ id: "projects", source });
          }}
        />
      )}

      {step.id === "projects" && (
        <ImportProjectsStep
          sourceLabel="Float"
          preview={step.source.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({ id: "credentials", source: step.source });
          }}
          onContinue={() => {
            setStep({ id: "clients", source: step.source });
          }}
        />
      )}

      {step.id === "clients" && (
        <ImportClientsStep
          sourceLabel="Float"
          externalClients={importPlan(step.source.preview).externalClients}
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={() => {
            setStep({ id: "projects", source: step.source });
          }}
          onContinue={() => {
            setStep({ id: "confirm", source: step.source });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ImportConfirmStep
          credentials={step.source.credentials}
          selection={importPlan(step.source.preview).selection}
          onBack={() => {
            setStep({ id: "clients", source: step.source });
          }}
        />
      )}
    </ImportAssistantCard>
  );
}
