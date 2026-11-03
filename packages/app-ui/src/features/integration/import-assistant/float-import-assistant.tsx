import { planImport } from "@recount/domain/integrations";
import { canAssignClient } from "@recount/domain/project";
import type {
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
} from "@recount/kernel";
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
import {
  listImportWorkspacesMutation,
  previewImportMutation,
} from "#atoms/integrations.ts";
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

interface FloatConnection {
  readonly credentials: Extract<
    ImportSourceCredentials,
    { readonly provider: "float" }
  >;
  readonly externalScopeId: ExternalScopeId;
  readonly preview: ImportPreview;
}

/** Every step after Connect carries the connection, so it cannot run without one. */
type FloatStep =
  | {
      readonly id: "intro" | "connect";
      readonly connection: FloatConnection | null;
    }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly connection: FloatConnection;
    };

export function FloatImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<FloatStep>({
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
          sourceLabel="Float"
          description="Connect Float, pick the projects you want, and match their clients to yours. Nothing changes in Float."
          onContinue={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
        />
      )}

      {step.id === "connect" && (
        <FloatConnectStep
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
          sourceLabel="Float"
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
          sourceLabel="Float"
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
          externalScopeId={step.connection.externalScopeId}
          selection={importPlan(step.connection.preview).selection}
          onBack={() => {
            setStep({ id: "clients", connection: step.connection });
          }}
        />
      )}
    </AssistantCard>
  );
}

const ConnectFloatSchema = ImportSourceCredentials.cases.float.fields.secrets;

interface FloatConnectStepProps {
  connection: FloatConnection | null;
  onBack: () => void;
  onConnected: (connection: FloatConnection) => void;
}

function FloatConnectStep({
  connection,
  onBack,
  onConnected,
}: FloatConnectStepProps) {
  const exitToast = useExitToast();

  const listImportWorkspaces = useWorkspaceAtomSet(
    listImportWorkspacesMutation,
    { mode: "promiseExit" }
  );

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = "import-float-connect";

  const defaultValues: typeof ConnectFloatSchema.Encoded = {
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
      onDynamic: Schema.toStandardSchemaV1(ConnectFloatSchema),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectFloatSchema)(value)
      );

      const credentials = { provider: "float", secrets } as const;

      const workspacesExit = await listImportWorkspaces({ credentials });

      if (Exit.isFailure(workspacesExit)) {
        exitToast(workspacesExit, {
          failure: "Couldn't connect to Float",
          errorMessages: { BadRequest: "Check the API key and try again." },
        });

        return;
      }

      // Float credentials reach one Float account, so there is no workspace to choose.
      const [workspace] = workspacesExit.value;

      if (workspace === undefined) {
        throw new Error("Float credentials reach no Float account.");
      }

      const exit = await previewImport({
        credentials,
        externalScopeId: workspace.externalScopeId,
      });

      exitToast(exit, { failure: "Couldn't read Float" });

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
      title="Connect Float"
      description="Your Float API key is only used for this import and isn't saved."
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
      </Form>
    </AssistantStep>
  );
}
