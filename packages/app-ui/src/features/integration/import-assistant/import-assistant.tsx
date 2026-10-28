import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { ClientImportChoice } from "@recount/protocol/rpc/v1";
import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import { listClientsQuery } from "#atoms/clients.ts";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";
import { equalsIgnoreCase } from "#lib/utils/equals-ignore-case.ts";

import type { ClientChoice } from "./clients-step.tsx";
import { ClientsStep } from "./clients-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { ConnectStep } from "./connect-step.tsx";
import type { ImportSource } from "./import-sources.ts";
import { importSources } from "./import-sources.ts";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep } from "./projects-step.tsx";

const steps = [
  { id: "intro", label: null },
  { id: "connect", label: "Connect" },
  { id: "projects", label: "Projects" },
  { id: "clients", label: "Clients" },
  { id: "confirm", label: "Confirm" },
] as const;

type Step = (typeof steps)[number]["id"];

interface ImportAssistantProps {
  source: ImportSource;
}

export function ImportAssistant({ source }: ImportAssistantProps) {
  const sourceLabel = importSources[source].label;

  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const [step, setStep] = useState<Step>("intro");
  // The API key stays in memory for this import only.
  const [apiKey, setApiKey] = useState("");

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

  const assignableClients = clients.filter(
    (client) => client.archivedAt === null
  );

  const projectsToImport = preview.projects.filter(
    (project) =>
      project.projectId === null && selectedProjectIds.has(project.externalId)
  );

  const clientsToMap = preview.clients
    .filter(
      (client) =>
        // An archived linked Client can't take new Projects, so its client is mapped again.
        !assignableClients.some(
          (existing) => existing.id === client.clientId
        ) &&
        projectsToImport.some(
          (project) => project.externalClientId === client.externalId
        )
    )
    .map((client) => ({
      externalId: client.externalId,
      name: client.name,
      choice:
        clientChoices.get(client.externalId) ??
        assignableClients.find((existing) =>
          equalsIgnoreCase(existing.name, client.name)
        )?.id ??
        "new",
    }));

  const stepIndex = steps.findIndex((candidate) => candidate.id === step);

  const goBack = () => {
    setStep(steps[stepIndex - 1]?.id ?? step);
  };

  const goForward = () => {
    setStep(steps[stepIndex + 1]?.id ?? step);
  };

  return (
    <div {...stylex.props(styles.card)}>
      <ol {...stylex.props(styles.steps)}>
        {steps.map(
          (candidate, index) =>
            candidate.label != null && (
              <li
                key={candidate.id}
                aria-current={candidate.id === step ? "step" : undefined}
                {...stylex.props(
                  styles.step,
                  index <= stepIndex && styles.reachedStep
                )}
              >
                {candidate.label}
              </li>
            )
        )}
      </ol>

      {step === "intro" && (
        <IntroStep sourceLabel={sourceLabel} onContinue={goForward} />
      )}

      {step === "connect" && (
        <ConnectStep
          source={source}
          sourceLabel={sourceLabel}
          apiKey={apiKey}
          onBack={goBack}
          onConnected={(connectedApiKey, loaded) => {
            setApiKey(connectedApiKey);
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
          sourceLabel={sourceLabel}
          preview={preview}
          selectedProjectIds={selectedProjectIds}
          onSelectedProjectIdsChange={setSelectedProjectIds}
          onBack={goBack}
          onContinue={goForward}
        />
      )}

      {step === "clients" && (
        <ClientsStep
          sourceLabel={sourceLabel}
          externalClients={clientsToMap}
          clients={assignableClients}
          onChoiceChange={(externalId, choice) => {
            setClientChoices(new Map(clientChoices).set(externalId, choice));
          }}
          onBack={goBack}
          onContinue={goForward}
        />
      )}

      {step === "confirm" && (
        <ConfirmStep
          source={source}
          apiKey={apiKey}
          plan={{
            externalProjectIds: projectsToImport.map(
              (project) => project.externalId
            ),
            clients: clientsToMap.map((client) => ({
              externalClientId: client.externalId,
              choice:
                client.choice === "new"
                  ? ClientImportChoice.cases.Create.make({})
                  : ClientImportChoice.cases.Link.make({
                      clientId: client.choice,
                    }),
            })),
          }}
          onBack={goBack}
        />
      )}
    </div>
  );
}

const styles = stylex.create({
  card: {
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
    height: "32rem",
  },
  steps: {
    margin: 0,
    padding: $spacing[4],
    gap: $spacing[4],
    listStyle: "none",
    display: "flex",
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
  },
  step: {
    color: $color.mutedForeground,
    flexBasis: 0,
    flexGrow: 1,
    fontSize: $fontSize.sm,
    paddingBlockStart: $spacing[2],
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 2,
  },
  reachedStep: {
    color: $color.foreground,
    borderTopColor: $color.foreground,
  },
});
