import { plural } from "@recount/kernel";
import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";
import { useTransition } from "react";

import { applyIntegrationImportMutation } from "#atoms/import.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
import { track } from "#runtime/runtime.ts";

interface IntegrationImportButtonProps {
  integrationId: IntegrationId;
}

export function IntegrationImportButton({
  integrationId,
}: IntegrationImportButtonProps) {
  const workspaceId = useWorkspaceId();
  const runEffect = useRunEffect();
  const toastManager = useToastManager();
  const exitToast = useExitToast();
  const [isPending, startTransition] = useTransition();

  const handleImport = async () => {
    const exit = await runEffect(
      applyIntegrationImportMutation(workspaceId, integrationId)
    );

    exitToast(exit, {
      failure: "Couldn't import projects",
      errorMessages: {
        "rpc/v1/IntegrationNotFoundError": "This integration no longer exists.",
      },
    });

    if (Exit.isSuccess(exit)) {
      const { imported, skipped } = exit.value;

      track({ name: "projects_imported", count: imported });
      toastManager.add({
        type: "success",
        title: plural(imported, {
          one: "Imported 1 project",
          other: `Imported ${imported} projects`,
        }),
        description:
          skipped > 0
            ? plural(skipped, {
                one: "1 was already imported.",
                other: `${skipped} were already imported.`,
              })
            : undefined,
      });
    }
  };

  return (
    <Button
      type="button"
      disabled={isPending}
      onClick={() => {
        startTransition(handleImport);
      }}
    >
      {isPending ? "Importing..." : "Import projects"}
    </Button>
  );
}
