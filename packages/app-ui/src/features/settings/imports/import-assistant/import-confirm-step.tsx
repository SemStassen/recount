import { plural } from "@recount/kernel";
import type {
  ImportSelection,
  ImportSourceCredentials,
} from "@recount/protocol/rpc/v1";
import { ClientImport } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { Exit } from "effect";
import { useTransition } from "react";

import { applyImportMutation } from "#atoms/import.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";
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
  const workspaceId = useWorkspaceId();
  const runEffect = useRunEffect();
  const toastManager = useToastManager();
  const exitToast = useExitToast();
  const [isPending, startTransition] = useTransition();

  const handleImport = async () => {
    const exit = await runEffect(
      applyImportMutation(workspaceId, { credentials, ...selection })
    );

    exitToast(exit, {
      failure: "Couldn't import",
      errorMessages: {
        BadRequest: "Go back and check the credentials, then try again.",
      },
    });

    if (Exit.isSuccess(exit)) {
      toastManager.add({
        type: "success",
        title: plural(exit.value.imported, {
          one: "Imported 1 project",
          other: `Imported ${exit.value.imported} projects`,
        }),
      });
      await navigate({ to: "/$workspaceSlug/projects" });
    }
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
              startTransition(handleImport);
            }}
          >
            {isPending ? "Importing..." : "Import"}
          </Button>
        </>
      }
    />
  );
}
