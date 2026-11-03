import {
  ApiKeyCredentialsValue,
  planImport,
} from "@recount/domain/integrations";
import type { ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { previewImportMutation } from "#atoms/integrations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantCard, useAssistantSteps } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep } from "./projects-step.tsx";

const EarlyCredentials = Schema.Struct({
  apiKey: ApiKeyCredentialsValue.fields.apiKey,
  apiSecret: Schema.NonEmptyString,
});

type EarlyCredentials = typeof EarlyCredentials.Type;

/** Early has no clients, so its activities import as projects without one. */
export function EarlyImportAssistant() {
  const { steps, step, stepIndex, goBack, goForward } = useAssistantSteps([
    { id: "intro", label: null },
    { id: "connect", label: "Connect" },
    { id: "projects", label: "Projects" },
    { id: "confirm", label: "Confirm" },
  ]);

  // The credentials stay in memory for this import only.
  const [credentials, setCredentials] = useState<EarlyCredentials | null>(null);

  const [preview, setPreview] = useState<ImportPreview>({
    clients: [],
    projects: [],
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  return (
    <AssistantCard steps={steps} stepIndex={stepIndex}>
      {step === "intro" && (
        <IntroStep
          sourceLabel="Early"
          description="Connect Early and pick the activities you want as projects. Nothing changes in Early."
          onContinue={goForward}
        />
      )}

      {step === "connect" && (
        <EarlyConnectStep
          credentials={credentials}
          onBack={goBack}
          onConnected={(connectedCredentials, loaded) => {
            setCredentials(connectedCredentials);
            setPreview(loaded);
            setSelectedProjectIds(
              new Set(
                loaded.projects
                  .filter((project) => project.projectId === null)
                  .map((project) => project.externalId)
              )
            );
            goForward();
          }}
        />
      )}

      {step === "projects" && (
        <ProjectsStep
          sourceLabel="Early"
          preview={preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={goBack}
          onContinue={goForward}
        />
      )}

      {step === "confirm" && credentials != null && (
        <ConfirmStep
          source="early"
          credentials={credentials}
          externalProjectIds={planImport(
            preview,
            selectedProjectIds
          ).projects.map((project) => project.externalId)}
          clients={{}}
          onBack={goBack}
        />
      )}
    </AssistantCard>
  );
}

interface EarlyConnectStepProps {
  credentials: EarlyCredentials | null;
  onBack: () => void;
  onConnected: (credentials: EarlyCredentials, preview: ImportPreview) => void;
}

function EarlyConnectStep({
  credentials,
  onBack,
  onConnected,
}: EarlyConnectStepProps) {
  const exitToast = useExitToast();

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = "import-early-connect";

  const defaultValues: typeof EarlyCredentials.Encoded = {
    apiKey: credentials?.apiKey ?? "",
    apiSecret: credentials?.apiSecret ?? "",
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(EarlyCredentials),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(EarlyCredentials)(value)
      );

      const exit = await previewImport({
        provider: "early",
        credentials: Redacted.make(input),
      });

      exitToast(exit, {
        failure: "Couldn't connect to Early",
        errorMessages: {
          BadRequest: "Check the API key and secret and try again.",
        },
      });

      if (Exit.isSuccess(exit)) {
        onConnected(input, exit.value);
      }
    },
  });

  return (
    <AssistantStep
      title="Connect Early"
      description="Your Early API key and secret are only used for this import and aren't saved."
      actions={
        <>
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <form.AppForm>
            {/* The actions sit outside the form to stay pinned below the scrolling body, so the button submits the form by id. */}
            <form.SubmitButton form={formId}>Continue</form.SubmitButton>
          </form.AppForm>
        </>
      }
    >
      <Form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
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
      </Form>
    </AssistantStep>
  );
}
