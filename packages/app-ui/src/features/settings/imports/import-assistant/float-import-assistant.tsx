import { FloatCredentials } from "@recount/domain/connector";
import type { ImportPreview } from "@recount/domain/import";
import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect, Redacted } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/client.ts";
import { previewImportRequest } from "#atoms/import.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { ImportAssistantLayout } from "./import-assistant-layout.tsx";
import { ImportAssistantStep } from "./import-assistant-step.tsx";
import type { ClientChoice } from "./import-clients-step.tsx";
import { ImportClientsStep, planClientImport } from "./import-clients-step.tsx";
import { ImportConfirmStep } from "./import-confirm-step.tsx";
import { ImportIntroStep } from "./import-intro-step.tsx";
import {
  ImportProjectsStep,
  unimportedProjectIds,
} from "./import-projects-step.tsx";

const FloatCredentialsForm = FloatCredentials.fields.secrets;

interface FloatSource {
  readonly credentials: FloatCredentials;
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
  const formId = "import-float-credentials";

  const form = useWorkspaceForm({
    formId,
    schema: FloatCredentialsForm,
    defaultValues: {
      apiKey:
        source === null
          ? ""
          : Redacted.value(source.credentials.secrets.apiKey),
    },
    onSubmit: Effect.fnUntraced(function* ({ value: secrets }) {
      const preview = yield* withExitToast(
        previewImportRequest({
          credentials: { provider: "float", secrets },
        }),
        {
          failure: "Couldn't read from Float",
          errorMessages: {
            "connector/ProviderCredentialsRejectedError":
              "Check the API key and try again.",
          },
        }
      );

      onSourceRead({
        credentials: { provider: "float", secrets },
        preview,
      });
    }),
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title="Float API key"
        description="Your Float API key is only used for this import and isn't saved."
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
  const clients = useWorkspaceQuerySuspense(listClientsQuery);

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
    <ImportAssistantLayout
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
    </ImportAssistantLayout>
  );
}
