import { planImport } from "@recount/domain/integrations";
import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import {
  ClientImport,
  ImportSourceCredentials,
} from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/clients.ts";
import { previewImportMutation } from "#atoms/integrations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomSuspense,
} from "#hooks/workspace-atoms.ts";
import { equalsIgnoreCase } from "#lib/utils/equals-ignore-case.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantCard } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import type { ClientChoice } from "./clients-step.tsx";
import { ClientsStep } from "./clients-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep, unimportedProjectIds } from "./projects-step.tsx";

interface TogglConnection {
  readonly credentials: Extract<
    ImportSourceCredentials,
    { readonly provider: "toggl" }
  >;
  readonly preview: ImportPreview;
}

/** Every step after Connect carries the connection, so it cannot run without one. */
type TogglStep =
  | {
      readonly id: "intro" | "connect";
      readonly connection: TogglConnection | null;
    }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly connection: TogglConnection;
    };

export function TogglImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<TogglStep>({
    id: "intro",
    connection: null,
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  const [clientChoices, setClientChoices] = useState<
    ReadonlyMap<ExternalClientId, ClientChoice>
  >(new Map());

  const assignableClients = clients.filter(canAssignClient);

  const importPlan = (preview: ImportPreview) => {
    const plan = planImport(preview, selectedProjectIds);

    const externalClients = plan.clients.map((client) => ({
      externalId: client.externalId,
      name: client.name,
      choice:
        clientChoices.get(client.externalId) ??
        assignableClients.find((existing) =>
          equalsIgnoreCase(existing.name, client.name)
        )?.id ??
        "new",
    }));

    return {
      externalClients,
      selection: {
        externalProjectIds: plan.projects.map((project) => project.externalId),
        clients: Object.fromEntries(
          externalClients.map((client) => [
            client.externalId,
            client.choice === "new"
              ? ClientImport.cases.Create.make({})
              : ClientImport.cases.Link.make({ clientId: client.choice }),
          ])
        ),
      },
    };
  };

  return (
    <AssistantCard
      steps={[
        { id: "connect", label: "Connect" },
        { id: "projects", label: "Projects" },
        { id: "clients", label: "Clients" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <IntroStep
          sourceLabel="Toggl"
          description="Connect Toggl, pick the projects you want, and match their clients to yours. Nothing changes in Toggl."
          onContinue={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
        />
      )}

      {step.id === "connect" && (
        <TogglConnectStep
          connection={step.connection}
          onBack={() => {
            setStep({ id: "intro", connection: step.connection });
          }}
          onConnected={(connection) => {
            setSelectedProjectIds(unimportedProjectIds(connection.preview));
            setClientChoices(new Map());
            setStep({ id: "projects", connection });
          }}
        />
      )}

      {step.id === "projects" && (
        <ProjectsStep
          sourceLabel="Toggl"
          preview={step.connection.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
          onContinue={() => {
            setStep({ id: "clients", connection: step.connection });
          }}
        />
      )}

      {step.id === "clients" && (
        <ClientsStep
          sourceLabel="Toggl"
          externalClients={importPlan(step.connection.preview).externalClients}
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={() => {
            setStep({ id: "projects", connection: step.connection });
          }}
          onContinue={() => {
            setStep({ id: "confirm", connection: step.connection });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ConfirmStep
          credentials={step.connection.credentials}
          selection={importPlan(step.connection.preview).selection}
          onBack={() => {
            setStep({ id: "clients", connection: step.connection });
          }}
        />
      )}
    </AssistantCard>
  );
}

const ConnectTogglSchema = ImportSourceCredentials.cases.toggl.fields.secrets;

interface TogglConnectStepProps {
  connection: TogglConnection | null;
  onBack: () => void;
  onConnected: (connection: TogglConnection) => void;
}

function TogglConnectStep({
  connection,
  onBack,
  onConnected,
}: TogglConnectStepProps) {
  const exitToast = useExitToast();

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = "import-toggl-connect";

  const defaultValues: typeof ConnectTogglSchema.Encoded = {
    apiKey:
      connection === null
        ? ""
        : Redacted.value(connection.credentials.secrets.apiKey),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectTogglSchema),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectTogglSchema)(value)
      );

      const credentials = { provider: "toggl", secrets } as const;

      const exit = await previewImport({ credentials });

      exitToast(exit, {
        failure: "Couldn't connect to Toggl",
        errorMessages: { BadRequest: "Check the API token and try again." },
      });

      if (Exit.isSuccess(exit)) {
        onConnected({ credentials, preview: exit.value });
      }
    },
  });

  return (
    <AssistantStep
      title="Connect Toggl"
      description="The import reads your default Toggl workspace. Your API token is only used for this import and isn't saved."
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
              label={{ children: "API token" }}
              input={{ type: "password", autoComplete: "off" }}
            />
          )}
        />
      </Form>
    </AssistantStep>
  );
}
