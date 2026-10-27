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

import type { ClientChoice } from "./clients-step.tsx";
import { ClientsStep } from "./clients-step.tsx";
import { ConfirmStep } from "./confirm-step.tsx";
import { ConnectStep } from "./connect-step.tsx";
import type { ImportSource } from "./import-sources.ts";
import { importSources } from "./import-sources.ts";
import { IntroStep } from "./intro-step.tsx";
import { ProjectsStep } from "./projects-step.tsx";

const steps = [
  { id: "connect", label: "Connect" },
  { id: "projects", label: "Projects" },
  { id: "clients", label: "Clients" },
  { id: "confirm", label: "Confirm" },
] as const;

/** The intro comes before the numbered steps, so the stepper leaves it out. */
type Step = "intro" | (typeof steps)[number]["id"];

type Preview = typeof ImportPreview.Type;

const normalizeName = (name: string) => name.trim().toLowerCase();

export function ImportAssistant({ source }: { source: ImportSource }) {
  // Each import source is an Integration Provider with its own API.
  const provider = source;
  const sourceLabel = importSources[source].label;

  const clients = useWorkspaceAtomSuspense(listClientsQuery);

  const [step, setStep] = useState<Step>("intro");
  // The API key stays in memory for this import only.
  const [apiKey, setApiKey] = useState("");

  const [preview, setPreview] = useState<Preview>({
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
      project.projectId === null && selectedProjectIds.has(project.id)
  );

  const clientsToMap = preview.clients
    .filter(
      (client) =>
        client.clientId === null &&
        projectsToImport.some(
          (project) => project.externalClientId === client.id
        )
    )
    .map((client) => ({
      id: client.id,
      name: client.name,
      choice:
        clientChoices.get(client.id) ??
        assignableClients.find(
          (existing) =>
            normalizeName(existing.name) === normalizeName(client.name)
        )?.id ??
        "new",
    }));

  const stepIndex = steps.findIndex((candidate) => candidate.id === step);

  const goBack = () => {
    setStep(steps[stepIndex - 1]?.id ?? "intro");
  };

  const goForward = () => {
    setStep(steps[stepIndex + 1]?.id ?? "confirm");
  };

  return (
    <div {...stylex.props(styles.card)}>
      <ol {...stylex.props(styles.steps)}>
        {steps.map((candidate, index) => (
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
        ))}
      </ol>

      {step === "intro" && (
        <IntroStep sourceLabel={sourceLabel} onContinue={goForward} />
      )}

      {step === "connect" && (
        <ConnectStep
          provider={provider}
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
                  .map((project) => project.id)
              )
            );
            setClientChoices(new Map());
            setStep("projects");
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
          clients={clientsToMap}
          choiceItems={[
            { value: "new", label: "New client" },
            ...assignableClients.map((client) => ({
              value: client.id,
              label: client.name,
            })),
          ]}
          onChoiceChange={(id, choice) => {
            setClientChoices(new Map(clientChoices).set(id, choice));
          }}
          onBack={goBack}
          onContinue={goForward}
        />
      )}

      {step === "confirm" && (
        <ConfirmStep
          provider={provider}
          apiKey={apiKey}
          plan={{
            externalProjectIds: projectsToImport.map((project) => project.id),
            clients: clientsToMap.map((client) => ({
              externalClientId: client.id,
              choice:
                client.choice === "new"
                  ? ClientImportChoice.cases.Create.make({})
                  : ClientImportChoice.cases.Link.make({
                      clientId: client.choice,
                    }),
            })),
          }}
          newClientCount={
            clientsToMap.filter((client) => client.choice === "new").length
          }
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
