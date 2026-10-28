import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { importIntegrationProjectsMutation } from "#atoms/integrations.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { track } from "#runtime/runtime.ts";

export function ImportProjectsButton({
  integrationId,
}: {
  integrationId: IntegrationId;
}) {
  const toastManager = useToastManager();

  const importProjectsResult = useWorkspaceAtomValue(
    importIntegrationProjectsMutation
  );

  const importProjects = useWorkspaceAtomSet(
    importIntegrationProjectsMutation,
    { mode: "promiseExit" }
  );

  const handleImport = async () => {
    const exit = await importProjects({ id: integrationId });

    Exit.match(exit, {
      onSuccess: (result) => {
        track({ name: "projects_imported", count: result.imported });
        toastManager.add({
          type: "success",
          title: `Imported ${result.imported} projects`,
          description:
            result.skipped > 0
              ? `${result.skipped} were already imported.`
              : undefined,
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't import projects",
          description: failureMessage(cause, {
            "rpc/v1/IntegrationNotFoundError":
              "This integration no longer exists.",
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
