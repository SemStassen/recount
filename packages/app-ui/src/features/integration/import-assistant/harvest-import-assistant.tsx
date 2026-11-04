import { planImport } from "@recount/domain/integrations";
import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type {
  ImportPreview,
  ImportSourceCredentials,
  ImportWorkspace,
} from "@recount/protocol/rpc/v1";
import {
  ClientImport,
  WorkspaceListCredentials,
} from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";
import { useState } from "react";

import { listClientsQuery } from "#atoms/clients.ts";
import { listImportWorkspacesMutation } from "#atoms/integrations.ts";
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
import type { WorkspacePreview } from "./workspace-step.tsx";
import { WorkspaceStep } from "./workspace-step.tsx";

interface HarvestConnection {
  readonly credentials: Extract<
    WorkspaceListCredentials,
    { readonly provider: "harvest" }
  >;
  readonly workspaces: ReadonlyArray<ImportWorkspace>;
}

type HarvestWorkspacePreview = WorkspacePreview<
  Extract<ImportSourceCredentials, { readonly provider: "harvest" }>
>;

/** Every step carries what the steps before it chose, so it cannot run without it. */
type HarvestStep =
  | {
      readonly id: "intro" | "connect";
      readonly connection: HarvestConnection | null;
    }
  | {
      readonly id: "workspace";
      readonly connection: HarvestConnection;
      readonly workspace: HarvestWorkspacePreview | null;
    }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly connection: HarvestConnection;
      readonly workspace: HarvestWorkspacePreview;
    };

export function HarvestImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<HarvestStep>({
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
        { id: "workspace", label: "Workspace" },
        { id: "projects", label: "Projects" },
        { id: "clients", label: "Clients" },
        { id: "confirm", label: "Confirm" },
      ]}
      currentStepId={step.id}
    >
      {step.id === "intro" && (
        <IntroStep
          sourceLabel="Harvest"
          description="Connect Harvest, pick the projects you want, and match their clients to yours. Nothing changes in Harvest."
          onContinue={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
        />
      )}

      {step.id === "connect" && (
        <HarvestConnectStep
          connection={step.connection}
          onBack={() => {
            setStep({ id: "intro", connection: step.connection });
          }}
          onConnected={(connection) => {
            setStep({ id: "workspace", connection, workspace: null });
          }}
        />
      )}

      {step.id === "workspace" && (
        <WorkspaceStep
          sourceLabel="Harvest"
          workspaces={step.connection.workspaces}
          workspaceId={step.workspace?.credentials.accountId ?? null}
          credentialsFor={(workspaceId) => ({
            ...step.connection.credentials,
            accountId: workspaceId,
          })}
          onBack={() => {
            setStep({ id: "connect", connection: step.connection });
          }}
          onContinue={(workspace) => {
            setSelectedProjectIds(unimportedProjectIds(workspace.preview));
            setClientChoices(new Map());
            setStep({ id: "projects", connection: step.connection, workspace });
          }}
        />
      )}

      {step.id === "projects" && (
        <ProjectsStep
          sourceLabel="Harvest"
          preview={step.workspace.preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={() => {
            setStep({
              id: "workspace",
              connection: step.connection,
              workspace: step.workspace,
            });
          }}
          onContinue={() => {
            setStep({
              id: "clients",
              connection: step.connection,
              workspace: step.workspace,
            });
          }}
        />
      )}

      {step.id === "clients" && (
        <ClientsStep
          sourceLabel="Harvest"
          externalClients={importPlan(step.workspace.preview).externalClients}
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={() => {
            setStep({
              id: "projects",
              connection: step.connection,
              workspace: step.workspace,
            });
          }}
          onContinue={() => {
            setStep({
              id: "confirm",
              connection: step.connection,
              workspace: step.workspace,
            });
          }}
        />
      )}

      {step.id === "confirm" && (
        <ConfirmStep
          credentials={step.workspace.credentials}
          selection={importPlan(step.workspace.preview).selection}
          onBack={() => {
            setStep({
              id: "clients",
              connection: step.connection,
              workspace: step.workspace,
            });
          }}
        />
      )}
    </AssistantCard>
  );
}

const ConnectHarvestSchema =
  WorkspaceListCredentials.cases.harvest.fields.secrets;

interface HarvestConnectStepProps {
  connection: HarvestConnection | null;
  onBack: () => void;
  onConnected: (connection: HarvestConnection) => void;
}

function HarvestConnectStep({
  connection,
  onBack,
  onConnected,
}: HarvestConnectStepProps) {
  const exitToast = useExitToast();

  const listImportWorkspaces = useWorkspaceAtomSet(
    listImportWorkspacesMutation,
    { mode: "promiseExit" }
  );

  const formId = "import-harvest-connect";

  const defaultValues: typeof ConnectHarvestSchema.Encoded = {
    accessToken:
      connection === null
        ? ""
        : Redacted.value(connection.credentials.secrets.accessToken),
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectHarvestSchema),
    },
    onSubmit: async ({ value }) => {
      const secrets = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectHarvestSchema)(value)
      );

      const credentials = { provider: "harvest", secrets } as const;

      const exit = await listImportWorkspaces({ credentials });

      exitToast(exit, {
        failure: "Couldn't connect to Harvest",
        errorMessages: { BadRequest: "Check the token and try again." },
      });

      if (Exit.isSuccess(exit)) {
        onConnected({ credentials, workspaces: exit.value });
      }
    },
  });

  return (
    <AssistantStep
      title="Connect Harvest"
      description="Your Harvest personal access token is only used for this import and isn't saved."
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
          name="accessToken"
          children={(field) => (
            <field.Input
              label={{ children: "Personal access token" }}
              input={{ type: "password", autoComplete: "off" }}
            />
          )}
        />
      </Form>
    </AssistantStep>
  );
}
