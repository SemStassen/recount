import { planImport } from "@recount/domain/integrations";
import type { ExternalProjectId, ExternalScopeId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ImportSourceCredentials } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import {
  listImportWorkspacesMutation,
  previewImportMutation,
} from "#atoms/integrations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantCard } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep, unimportedProjectIds } from "./projects-step.tsx";

interface EarlyConnection {
  readonly credentials: Extract<
    ImportSourceCredentials,
    { readonly provider: "early" }
  >;
  readonly externalScopeId: ExternalScopeId;
  readonly preview: ImportPreview;
}

/** Every step after Connect carries the connection, so it cannot run without one. */
type EarlyStep =
  | {
      readonly id: "intro" | "connect";
      readonly connection: EarlyConnection | null;
    }
  | {
      readonly id: "projects" | "confirm";
      readonly connection: EarlyConnection;
    };

/** Early has no clients, so its activities import as projects without one. */
export function EarlyImportAssistant() {
  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<EarlyStep>({
    id: "intro",
    connection: null,
  });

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
            setStep({ id: "connect", connection: step.connection });
          }}
        />
      )}

      {step.id === "connect" && (
        <EarlyConnectStep
          connection={step.connection}
          onBack={() => {
            setStep({ id: "intro", connection: step.connection });
          }}
          onConnected={(connection) => {
            setSelectedProjectIds(unimportedProjectIds(connection.preview));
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
          credentials={step.connection.credentials}
          externalScopeId={step.connection.externalScopeId}
          selection={{
            externalProjectIds: planImport(
              step.connection.preview,
              selectedProjectIds
            ).projects.map((project) => project.externalId),
            clients: {},
          }}
          onBack={() => {
            setStep({ id: "projects", connection: step.connection });
          }}
        />
      )}
    </AssistantCard>
  );
}

const ConnectEarlySchema = ImportSourceCredentials.cases.early.fields.secrets;

interface EarlyConnectStepProps {
  connection: EarlyConnection | null;
  onBack: () => void;
  onConnected: (connection: EarlyConnection) => void;
}

function EarlyConnectStep({
  connection,
  onBack,
  onConnected,
}: EarlyConnectStepProps) {
  const exitToast = useExitToast();

  const listImportWorkspaces = useWorkspaceAtomSet(
    listImportWorkspacesMutation,
    { mode: "promiseExit" }
  );

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = "import-early-connect";

  const defaultValues: typeof ConnectEarlySchema.Encoded = {
    apiKey:
      connection === null
        ? ""
        : Redacted.value(connection.credentials.secrets.apiKey),
    apiSecret:
      connection === null
        ? ""
        : Redacted.value(connection.credentials.secrets.apiSecret),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectEarlySchema),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectEarlySchema)(value)
      );

      const credentials = { provider: "early", secrets } as const;

      const workspacesExit = await listImportWorkspaces({ credentials });

      if (Exit.isFailure(workspacesExit)) {
        exitToast(workspacesExit, {
          failure: "Couldn't connect to Early",
          errorMessages: {
            BadRequest: "Check the API key and secret and try again.",
          },
        });

        return;
      }

      // Early credentials reach one Early account, so there is no workspace to choose.
      const [workspace] = workspacesExit.value;

      if (workspace === undefined) {
        throw new Error("Early credentials reach no Early account.");
      }

      const exit = await previewImport({
        credentials,
        externalScopeId: workspace.externalScopeId,
      });

      exitToast(exit, { failure: "Couldn't read Early" });

      if (Exit.isSuccess(exit)) {
        onConnected({
          credentials,
          externalScopeId: workspace.externalScopeId,
          preview: exit.value,
        });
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
