import { planImport } from "@recount/domain/integrations";
import { canAssignClient } from "@recount/domain/project";
import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ClientImport } from "@recount/protocol/rpc/v1";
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
import { ProjectsStep } from "./projects-step.tsx";

const HarvestCredentialsValue = Schema.Struct({
  accessToken: Schema.NonEmptyString,
});

type HarvestCredentialsValue = typeof HarvestCredentialsValue.Type;

interface HarvestConnection {
  readonly credentials: HarvestCredentialsValue;
  readonly preview: ImportPreview;
}

/** Every step after Connect carries the connection, so it cannot run without one. */
type HarvestStep =
  | { readonly id: "intro" }
  | { readonly id: "connect"; readonly connection: HarvestConnection | null }
  | {
      readonly id: "projects" | "clients" | "confirm";
      readonly connection: HarvestConnection;
    };

export function HarvestImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  // The credentials stay in memory for this import only.
  const [step, setStep] = useState<HarvestStep>({ id: "intro" });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  const [clientChoices, setClientChoices] = useState<
    ReadonlyMap<ExternalClientId, ClientChoice>
  >(new Map());

  const assignableClients = clients.filter(canAssignClient);

  const importPlan = (preview: ImportPreview) => {
    const plan = planImport(preview, selectedProjectIds);

    return {
      projects: plan.projects,
      clients: plan.clients.map((client) => ({
        externalId: client.externalId,
        name: client.name,
        choice:
          clientChoices.get(client.externalId) ??
          assignableClients.find((existing) =>
            equalsIgnoreCase(existing.name, client.name)
          )?.id ??
          "new",
      })),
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
          sourceLabel="Harvest"
          description="Connect Harvest, pick the projects you want, and match their clients to yours. Nothing changes in Harvest."
          onContinue={() => {
            setStep({ id: "connect", connection: null });
          }}
        />
      )}

      {step.id === "connect" && (
        <HarvestConnectStep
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
            setClientChoices(new Map());
            setStep({ id: "projects", connection });
          }}
        />
      )}

      {step.id === "projects" && (
        <ProjectsStep
          sourceLabel="Harvest"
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
          sourceLabel="Harvest"
          externalClients={importPlan(step.connection.preview).clients}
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
          credentials={{
            provider: "harvest",
            accessToken: Redacted.make(step.connection.credentials.accessToken),
          }}
          externalProjectIds={importPlan(step.connection.preview).projects.map(
            (project) => project.externalId
          )}
          clients={Object.fromEntries(
            importPlan(step.connection.preview).clients.map((client) => [
              client.externalId,
              client.choice === "new"
                ? ClientImport.cases.Create.make({})
                : ClientImport.cases.Link.make({ clientId: client.choice }),
            ])
          )}
          onBack={() => {
            setStep({ id: "clients", connection: step.connection });
          }}
        />
      )}
    </AssistantCard>
  );
}

interface HarvestConnectStepProps {
  credentials: HarvestCredentialsValue | null;
  onBack: () => void;
  onConnected: (connection: HarvestConnection) => void;
}

function HarvestConnectStep({
  credentials,
  onBack,
  onConnected,
}: HarvestConnectStepProps) {
  const exitToast = useExitToast();

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = "import-harvest-connect";

  const defaultValues: typeof HarvestCredentialsValue.Encoded = {
    accessToken: credentials?.accessToken ?? "",
  };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(HarvestCredentialsValue),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(HarvestCredentialsValue)(value)
      );

      const exit = await previewImport({
        credentials: {
          provider: "harvest",
          accessToken: Redacted.make(input.accessToken),
        },
      });

      exitToast(exit, {
        failure: "Couldn't connect to Harvest",
        errorMessages: { BadRequest: "Check the token and try again." },
      });

      if (Exit.isSuccess(exit)) {
        onConnected({ credentials: input, preview: exit.value });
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
