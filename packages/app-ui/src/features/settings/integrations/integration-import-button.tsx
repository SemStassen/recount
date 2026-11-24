import { ApplyIntegrationImportCommand } from "@recount/domain/import";
import { plural } from "@recount/kernel";
import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { applyIntegrationImportMutation } from "#atoms/import.ts";
import { useWorkspaceAtom } from "#hooks/use-workspace-atom.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { track } from "#runtime/runtime.ts";

interface IntegrationImportButtonProps {
  integrationId: IntegrationId;
}

export function IntegrationImportButton({
  integrationId,
}: IntegrationImportButtonProps) {
  const toastManager = useToastManager();

  const [importProjectsResult, importProjects] = useWorkspaceAtom(
    applyIntegrationImportMutation,
    { mode: "promiseExit" }
  );

  const handleImport = async () => {
    const exit = await importProjects(
      ApplyIntegrationImportCommand.make({ integrationId })
    );

    Exit.match(exit, {
      onSuccess: (result) => {
        track({ name: "projects_imported", count: result.imported });
        toastManager.add({
          type: "success",
          title: plural(result.imported, {
            one: "Imported 1 project",
            other: `Imported ${result.imported} projects`,
          }),
          description:
            result.skipped > 0
              ? plural(result.skipped, {
                  one: "1 was already imported.",
                  other: `${result.skipped} were already imported.`,
                })
              : undefined,
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't import projects",
          description: failureMessage(cause, {
            "integration/IntegrationNotFoundError":
              "This integration no longer exists.",
            "connector/ProviderCredentialsRejectedError":
              "The provider rejected the saved API key. Disconnect and connect again with a new key.",
          }),
        });
      },
    });
  };

  return (
    <Button
      type="button"
      disabled={importProjectsResult.waiting}
      onClick={handleImport}
    >
      {importProjectsResult.waiting ? "Importing..." : "Import projects"}
    </Button>
  );
}
