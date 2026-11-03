import type { ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { plural } from "@recount/kernel";
import type { ImportSourceCredentials } from "@recount/protocol/rpc/v1";
import { ClientImport } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";

import { applyImportMutation } from "#atoms/integrations.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

import { AssistantStep } from "./assistant-step.tsx";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

interface ConfirmStepProps {
  credentials: ImportSourceCredentials;
  /** The external projects to copy, and how each of their external clients becomes a Client. */
  selection: {
    externalProjectIds: ReadonlyArray<ExternalProjectId>;
    clients: Readonly<Record<ExternalClientId, ClientImport>>;
  };
  onBack: () => void;
}

export function ConfirmStep({
  credentials,
  selection,
  onBack,
}: ConfirmStepProps) {
  const navigate = workspaceRoute.useNavigate();
  const toastManager = useToastManager();

  const [applyImportResult, applyImport] = useWorkspaceAtom(
    applyImportMutation,
    { mode: "promiseExit" }
  );

  const handleImport = async () => {
    const exit = await applyImport({ credentials, ...selection });

    Exit.match(exit, {
      onSuccess: (result) => {
        toastManager.add({
          type: "success",
          title: plural(result.imported, {
            one: "Imported 1 project",
            other: `Imported ${result.imported} projects`,
          }),
        });
        void navigate({ to: "/$workspaceSlug/projects" });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't import",
          description: failureMessage(cause),
        });
      },
    });
  };

  const projectCount = selection.externalProjectIds.length;

  const projects = plural(projectCount, {
    one: "1 project",
    other: `${projectCount} projects`,
  });

  const newClientCount = Object.values(selection.clients).filter(
    ClientImport.guards.Create
  ).length;

  return (
    <AssistantStep
      title="Confirm"
      description={
        newClientCount === 0
          ? `Import ${projects}.`
          : `Import ${projects} and create ${plural(newClientCount, { one: "1 client", other: `${newClientCount} clients` })}.`
      }
      actions={
        <>
          <Button
            variant="ghost"
            disabled={applyImportResult.waiting}
            onClick={onBack}
          >
            Back
          </Button>
          <Button
            disabled={applyImportResult.waiting}
            aria-busy={applyImportResult.waiting}
            onClick={() => {
              void handleImport();
            }}
          >
            {applyImportResult.waiting ? "Importing..." : "Import"}
          </Button>
        </>
      }
    />
  );
}
