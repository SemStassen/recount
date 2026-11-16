import { planImport } from "@recount/domain/import";
import type { ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ImportSourceCredentials } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { previewImportMutation } from "#atoms/imports.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantCard } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep, unimportedProjectIds } from "./projects-step.tsx";

interface EarlySource {
  readonly credentials: Extract<
    ImportSourceCredentials,
    { readonly provider: "early" }
  >;
  readonly preview: ImportPreview;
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
  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<EarlyStep>({
    id: "intro",
    source: null,
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  return (
    <AssistantCard
      steps={[
        { id: "credentials", label: "API key" },
        { id: "projects", label: "Projects" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <IntroStep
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
        <ProjectsStep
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
        <ConfirmStep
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
    </AssistantCard>
  );
}

const EarlyCredentialsForm = ImportSourceCredentials.cases.early.fields.secrets;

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
  const exitToast = useExitToast();

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = "import-early-credentials";

  const defaultValues: typeof EarlyCredentialsForm.Encoded = {
    apiKey:
      source === null ? "" : Redacted.value(source.credentials.secrets.apiKey),
    apiSecret:
      source === null
        ? ""
        : Redacted.value(source.credentials.secrets.apiSecret),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(EarlyCredentialsForm),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(EarlyCredentialsForm)(value)
      );

      const credentials = { provider: "early", secrets } as const;

      const exit = await previewImport({ credentials });

      exitToast(exit, {
        failure: "Couldn't read from Early",
        errorMessages: {
          BadRequest: "Check the API key and secret and try again.",
        },
      });

      if (Exit.isSuccess(exit)) {
        onSourceRead({ credentials, preview: exit.value });
      }
    },
  });

  return (
    <form.AppForm>
      <AssistantStep
        title="Early API key"
        description="Your Early API key and secret are only used for this import and aren't saved."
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
      </AssistantStep>
    </form.AppForm>
  );
}
