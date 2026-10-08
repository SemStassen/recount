import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Exit } from "effect";

import { importIntegrationProjectsMutation } from "#atoms/integrations.ts";
import {
  useWorkspaceAtomSet,
  useWorkspaceAtomValue,
} from "#atoms/workspace-scope.tsx";

export function ImportProjectsButton({
  integrationId,
}: {
  integrationId: IntegrationId;
}) {
  const importProjectsResult = useWorkspaceAtomValue(
    importIntegrationProjectsMutation
  );

  const importProjects = useWorkspaceAtomSet(
    importIntegrationProjectsMutation,
    { mode: "promiseExit" }
  );

  const handleImport = async () => {
    const exit = await importProjects({ payload: { id: integrationId } });

    Exit.match(exit, {
      onSuccess: (result) => {
        console.log(
          `Imported ${result.imported} projects. ${result.skipped} already imported.`
        );
      },
      onFailure: () => {
        console.error(
          "Could not import projects. Check your Linear connection and try again."
        );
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
