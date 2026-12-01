import type { ImportSourceCredentials } from "@recount/domain/connector";
import { ApplyImportCommand, ClientImport } from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import { plural } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Exit } from "effect";

import { useMutate } from "#command/use-mutate.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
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
  const exitToast = useExitToast();

  const { mutate, isPending } = useMutate();

  const handleImport = async () => {
    const exit = await mutate(
      ApplyImportCommand.make({ credentials, ...selection })
    );

    if (Exit.isSuccess(exit)) {
      exitToast(exit, {
        success: plural(exit.value.imported, {
          one: "Imported 1 project",
          other: `Imported ${exit.value.imported} projects`,
        }),
        failure: "Couldn't import",
      });
      void navigate({ to: "/$workspaceSlug/projects" });

      return;
    }

    exitToast(exit, {
      failure: "Couldn't import",
      errorMessages: {
        "connector/ProviderCredentialsRejectedError":
          "Go back and check the credentials, then try again.",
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
          <Button variant="ghost" disabled={isPending} onClick={onBack}>
            Back
          </Button>
          <Button
            disabled={isPending}
            aria-busy={isPending}
            onClick={() => {
              void handleImport();
            }}
          >
            {isPending ? "Importing..." : "Import"}
          </Button>
        </>
      }
    />
  );
}
