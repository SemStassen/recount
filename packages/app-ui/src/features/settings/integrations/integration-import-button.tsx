import { ApplyIntegrationImportCommand } from "@recount/domain/import";
import { plural } from "@recount/kernel";
import type { IntegrationId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { track } from "#runtime/runtime.ts";

interface IntegrationImportButtonProps {
  integrationId: IntegrationId;
}

export function IntegrationImportButton({
  integrationId,
}: IntegrationImportButtonProps) {
  const toastManager = useToastManager();
  const exitToast = useExitToast();

  const { mutate, isPending } = useMutate();

  const handleImport = async () => {
    const exit = await mutate(
      ApplyIntegrationImportCommand.make({ integrationId })
    );

    exitToast(exit, {
      failure: "Couldn't import projects",
      errorMessages: {
        "integration/IntegrationNotFoundError":
          "This integration no longer exists.",
        "connector/ProviderCredentialsRejectedError":
          "The provider rejected the saved API key. Disconnect and connect again with a new key.",
      },
    });

    if (Exit.isSuccess(exit)) {
      const result = exit.value;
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
    }
  };

  return (
    <Button type="button" disabled={isPending} onClick={handleImport}>
      {isPending ? "Importing..." : "Import projects"}
    </Button>
  );
}
