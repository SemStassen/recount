import { planImport } from "@recount/domain/integrations";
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

import { AssistantCard } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep } from "./projects-step.tsx";

const EarlyCredentialsValue = Schema.Struct({
  apiKey: Schema.NonEmptyString,
  apiSecret: Schema.NonEmptyString,
});

type EarlyCredentialsValue = typeof EarlyCredentialsValue.Type;

interface EarlyConnection {
  readonly credentials: EarlyCredentialsValue;
  readonly preview: ImportPreview;
}

/** Every step after Connect carries the connection, so it cannot run without one. */
type EarlyStep =
  | { readonly id: "intro" }
  | { readonly id: "connect"; readonly connection: EarlyConnection | null }
  | {
      readonly id: "projects" | "confirm";
      readonly connection: EarlyConnection;
    };

/** Early has no clients, so its activities import as projects without one. */
export function EarlyImportAssistant() {
  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<EarlyStep>({ id: "intro" });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  return (
    <AssistantCard
      steps={[
        { id: "connect", label: "Connect" },
        { id: "projects", label: "Projects" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <IntroStep
          sourceLabel="Early"
          description="Connect Early and pick the activities you want as projects. Nothing changes in Early."
          onContinue={() => {
            setStep({ id: "connect", connection: null });
          }}
        />
      )}

      {step.id === "connect" && (
        <EarlyConnectStep
          credentials={step.connection?.credentials ?? null}
          onBack={() => {
            setStep({ id: "intro" });
          }}
          onConnected={(connection) => {
            setSelectedProjectIds(
              new Set(
                connection.preview.projects
                  .filter((project) => project.projectId === null)
                  .map((project) => project.externalId)
              )
            );
            setStep({ id: "projects", connection });
          }}
        />
      )}

      {step.id === "projects" && (
        <ProjectsStep
          sourceLabel="Early"
          preview={step.connection.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
          onContinue={() => {
            setStep({ id: "confirm", connection: step.connection });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ConfirmStep
          credentials={{
            provider: "early",
            apiKey: Redacted.make(step.connection.credentials.apiKey),
            apiSecret: Redacted.make(step.connection.credentials.apiSecret),
          }}
          externalProjectIds={planImport(
            step.connection.preview,
            selectedProjectIds
          ).projects.map((project) => project.externalId)}
          clients={{}}
          onBack={() => {
            setStep({ id: "projects", connection: step.connection });
          }}
        />
      )}
    </AssistantCard>
  );
}

interface EarlyConnectStepProps {
  credentials: EarlyCredentialsValue | null;
  onBack: () => void;
  onConnected: (connection: EarlyConnection) => void;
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

  const defaultValues: typeof EarlyCredentialsValue.Encoded = {
    apiKey: credentials?.apiKey ?? "",
    apiSecret: credentials?.apiSecret ?? "",
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(EarlyCredentialsValue),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(EarlyCredentialsValue)(value)
      );

      const exit = await previewImport({
        credentials: {
          provider: "early",
          apiKey: Redacted.make(input.apiKey),
          apiSecret: Redacted.make(input.apiSecret),
        },
      });

      exitToast(exit, {
        failure: "Couldn't connect to Early",
        errorMessages: {
          BadRequest: "Check the API key and secret and try again.",
        },
      });

      if (Exit.isSuccess(exit)) {
        onConnected({ credentials: input, preview: exit.value });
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
