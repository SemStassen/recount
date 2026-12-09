import { EarlyCredentials } from "@recount/domain/connector";
import { planImport } from "@recount/domain/import";
import type { ImportPreview } from "@recount/domain/import";
import type { ExternalProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect, Redacted } from "effect";
import { useState } from "react";

import { previewImportRequest } from "#atoms/import.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { ImportAssistantLayout } from "./import-assistant-layout.tsx";
import { ImportAssistantStep } from "./import-assistant-step.tsx";
import { ImportConfirmStep } from "./import-confirm-step.tsx";
import { ImportIntroStep } from "./import-intro-step.tsx";
import {
  ImportProjectsStep,
  unimportedProjectIds,
} from "./import-projects-step.tsx";

const EarlyCredentialsForm = EarlyCredentials.fields.secrets;

interface EarlySource {
  readonly credentials: EarlyCredentials;
  readonly preview: ImportPreview;
}

interface EarlyCredentialsStepProps {
  source: EarlySource | null;
  onBack: () => void;
  onSourceRead: (source: EarlySource) => void;
}

function EarlyCredentialsStep({
  source,
  onBack,
  onSourceRead,
}: EarlyCredentialsStepProps) {
  const formId = "import-early-credentials";

  const form = useWorkspaceForm({
    formId,
    schema: EarlyCredentialsForm,
    defaultValues: {
      apiKey:
        source === null
          ? ""
          : Redacted.value(source.credentials.secrets.apiKey),
      apiSecret:
        source === null
          ? ""
          : Redacted.value(source.credentials.secrets.apiSecret),
    },
    onSubmit: Effect.fnUntraced(function* ({ value: secrets }) {
      const preview = yield* withExitToast(
        previewImportRequest({
          credentials: { provider: "early", secrets },
        }),
        {
          failure: "Couldn't read from Early",
          errorMessages: {
            "connector/ProviderCredentialsRejectedError":
              "Check the API key and secret and try again.",
          },
        }
      );

      onSourceRead({
        credentials: { provider: "early", secrets },
        preview,
      });
    }),
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title="Early API key"
        description="Your Early API key and secret are only used for this import and aren't saved."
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
          <form.AppField
            name="apiSecret"
            children={(field) => (
              <field.Input
                label={{ children: "API secret" }}
                input={{ type: "password", autoComplete: "off" }}
              />
            )}
          />
        </form.Form>
      </ImportAssistantStep>
    </form.AppForm>
  );
}

type EarlyStep =
  | {
      readonly id: "intro" | "credentials";
      readonly source: EarlySource | null;
    }
  | {
      readonly id: "projects" | "confirm";
      readonly source: EarlySource;
    };

/** Early has no clients, so its activities import as projects without one. */
export function EarlyImportAssistant() {
  const [step, setStep] = useState<EarlyStep>({
    id: "intro",
    source: null,
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  return (
    <ImportAssistantLayout
      steps={[
        { id: "credentials", label: "API key" },
        { id: "projects", label: "Projects" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <ImportIntroStep
          sourceLabel="Early"
          description="Enter your Early API key and pick the activities you want as projects. Nothing changes in Early."
          onContinue={() => {
            setStep({ id: "credentials", source: step.source });
          }}
        />
      )}

      {step.id === "credentials" && (
        <EarlyCredentialsStep
          source={step.source}
          onBack={() => {
            setStep({ id: "intro", source: step.source });
          }}
          onSourceRead={(source) => {
            setSelectedProjectIds(unimportedProjectIds(source.preview));
            setStep({ id: "projects", source });
          }}
        />
      )}

      {step.id === "projects" && (
        <ImportProjectsStep
          sourceLabel="Early"
          preview={step.source.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({ id: "credentials", source: step.source });
          }}
          onContinue={() => {
            setStep({ id: "confirm", source: step.source });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ImportConfirmStep
          credentials={step.source.credentials}
          selection={{
            externalProjectIds: planImport(
              step.source.preview,
              selectedProjectIds
            ).projects.map((project) => project.externalId),
            clients: {},
          }}
          onBack={() => {
            setStep({ id: "projects", source: step.source });
          }}
        />
      )}
    </ImportAssistantLayout>
  );
}
