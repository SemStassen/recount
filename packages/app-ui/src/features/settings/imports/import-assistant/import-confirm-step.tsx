import type { ImportSourceCredentials } from "@recount/domain/connector";
import { ApplyImportCommand, ClientImport } from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import { plural } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { usePendingRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { ImportAssistantStep } from "./import-assistant-step.tsx";

const applyImport = Effect.fnUntraced(function* (
  credentials: ImportSourceCredentials,
  selection: ImportSelection
) {
  yield* withExitToast(
    mutateWorkspace(ApplyImportCommand.make({ credentials, ...selection })),
    {
      success: ({ imported }) => ({
        type: "success",
        title: plural(imported, {
          one: "Imported 1 project",
          other: `Imported ${imported} projects`,
        }),
      }),
      failure: "Couldn't import",
      errorMessages: {
        "connector/ProviderCredentialsRejectedError":
          "Go back and check the credentials, then try again.",
      },
    }
  );

  yield* navigateTo({
    from: "/$workspaceSlug",
    to: "/$workspaceSlug/projects",
  });
});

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
  const [runEffect, isPending] = usePendingRunner(useWorkspaceRunner());

  const handleApplyImport = () => {
    void runEffect(applyImport(credentials, selection));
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
            onClick={handleApplyImport}
          >
            Import
          </Button>
        </>
      }
    />
  );
}
