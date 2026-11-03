import {
  HarvestCredentialsValue,
  planImport,
} from "@recount/domain/integrations";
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

import { AssistantCard, useAssistantSteps } from "./assistant-card.tsx";
import { AssistantStep } from "./assistant-step.tsx";
import type { ClientChoice } from "./clients-step.tsx";
import { ClientsStep } from "./clients-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep } from "./projects-step.tsx";

export function HarvestImportAssistant() {
  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const { steps, step, stepIndex, goBack, goForward } = useAssistantSteps([
    { id: "intro", label: null },
    { id: "connect", label: "Connect" },
    { id: "projects", label: "Projects" },
    { id: "clients", label: "Clients" },
    { id: "confirm", label: "Confirm" },
  ]);

  // The credentials stay in memory for this import only.
  const [credentials, setCredentials] = useState<
    typeof HarvestCredentialsValue.Type | null
  >(null);

  const [preview, setPreview] = useState<ImportPreview>({
    clients: [],
    projects: [],
  });

  const [selectedProjectIds, setSelectedProjectIds] = useState<
    ReadonlySet<ExternalProjectId>
  >(new Set());

  const [clientChoices, setClientChoices] = useState<
    ReadonlyMap<ExternalClientId, ClientChoice>
  >(new Map());

  const assignableClients = clients.filter(canAssignClient);

  const plan = planImport(preview, selectedProjectIds);

  const clientsToMap = plan.clients.map((client) => ({
    externalId: client.externalId,
    name: client.name,
    choice:
      clientChoices.get(client.externalId) ??
      assignableClients.find((existing) =>
        equalsIgnoreCase(existing.name, client.name)
      )?.id ??
      "new",
  }));

  return (
    <AssistantCard steps={steps} stepIndex={stepIndex}>
      {step === "intro" && (
        <IntroStep
          sourceLabel="Harvest"
          description="Connect Harvest, pick the projects you want, and match their clients to yours. Nothing changes in Harvest."
          onContinue={goForward}
        />
      )}

      {step === "connect" && (
        <HarvestConnectStep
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
            setClientChoices(new Map());
            goForward();
          }}
        />
      )}

      {step === "projects" && (
        <ProjectsStep
          sourceLabel="Harvest"
          preview={preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={goBack}
          onContinue={goForward}
        />
      )}

      {step === "clients" && (
        <ClientsStep
          sourceLabel="Harvest"
          externalClients={clientsToMap}
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={goBack}
          onContinue={goForward}
        />
      )}

      {step === "confirm" && credentials != null && (
        <ConfirmStep
          credentials={{
            provider: "harvest",
            accessToken: Redacted.make(credentials.accessToken),
          }}
          externalProjectIds={plan.projects.map(
            (project) => project.externalId
          )}
          clients={Object.fromEntries(
            clientsToMap.map((client) => [
              client.externalId,
              client.choice === "new"
                ? ClientImport.cases.Create.make({})
                : ClientImport.cases.Link.make({ clientId: client.choice }),
            ])
          )}
          onBack={goBack}
        />
      )}
    </AssistantCard>
  );
}

interface HarvestConnectStepProps {
  credentials: typeof HarvestCredentialsValue.Type | null;
  onBack: () => void;
  onConnected: (
    credentials: typeof HarvestCredentialsValue.Type,
    preview: ImportPreview
  ) => void;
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
        onConnected(input, exit.value);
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
