import type { ImportSourceCredentials } from "@recount/domain/connector";
import { ApplyImportCommand, ClientImport } from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import { plural } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { applyImportMutation } from "#atoms/import.ts";
import { useWorkspaceAtom } from "#hooks/use-workspace-atom.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { workspaceRoute } from "#lib/workspace-route.ts";

import { ImportAssistantStep } from "./import-assistant-step.tsx";

interface ImportConfirmStepProps {
  credentials: ImportSourceCredentials;
  selection: ImportSelection;
  onBack: () => void;
}

export function ImportConfirmStep({
  credentials,
  selection,
  onBack,
}: ImportConfirmStepProps) {
  const navigate = workspaceRoute.useNavigate();
  const toastManager = useToastManager();

  const [applyImportResult, applyImport] = useWorkspaceAtom(
    applyImportMutation,
    { mode: "promiseExit" }
  );

  const handleImport = async () => {
    const exit = await applyImport(
      ApplyImportCommand.make({ credentials, ...selection })
    );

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
          description: failureMessage(cause, {
            "connector/ProviderCredentialsRejectedError":
              "Go back and check the credentials, then try again.",
          }),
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
    ClientImport.isAnyOf(["Create"])
  ).length;

  return (
    <ImportAssistantStep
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
