import { plural } from "@recount/kernel";
import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { importIntegrationProjectsMutation } from "#atoms/integrations.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { track } from "#runtime/runtime.ts";

interface ImportProjectsButtonProps {
  integrationId: IntegrationId;
}

export function ImportProjectsButton({
  integrationId,
}: ImportProjectsButtonProps) {
  const toastManager = useToastManager();

  const [importProjectsResult, importProjects] = useWorkspaceAtom(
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
