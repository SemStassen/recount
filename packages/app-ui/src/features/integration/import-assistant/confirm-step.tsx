import type { IntegrationProvider } from "@recount/domain/integrations";
import { plural } from "@recount/kernel";
import type { ImportPlan } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { useToastManager } from "@recount/ui/toast";
import { getRouteApi } from "@tanstack/react-router";
import { Exit } from "effect";
import { useState } from "react";

import { applyImportMutation } from "#atoms/integrations.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";

import { AssistantStep } from "./assistant-step.tsx";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

interface ConfirmStepProps {
  provider: IntegrationProvider;
  apiKey: string;
  plan: ImportPlan;
  newClientCount: number;
  onBack: () => void;
}

export function ConfirmStep({
  provider,
  apiKey,
  plan,
  newClientCount,
  onBack,
}: ConfirmStepProps) {
  const navigate = workspaceRoute.useNavigate();
  const toastManager = useToastManager();

  const applyImport = useWorkspaceAtomSet(applyImportMutation, {
    mode: "promiseExit",
  });

  const [isImporting, setIsImporting] = useState(false);

  const handleImport = async () => {
    setIsImporting(true);

    const exit = await applyImport({
      provider,
      credentials: { apiKey },
      plan,
    });

    setIsImporting(false);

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
          description: failureMessage(cause, {}),
        });
      },
    });
  };

  const projectCount = plan.externalProjectIds.length;

  const projects = plural(projectCount, {
    one: "1 project",
    other: `${projectCount} projects`,
  });

  const clients = plural(newClientCount, {
    one: "1 client",
    other: `${newClientCount} clients`,
  });

  return (
    <AssistantStep
      title="Confirm"
      description={
        newClientCount === 0
          ? `Import ${projects}.`
          : `Import ${projects} and create ${clients}.`
      }
      actions={
        <>
          <Button variant="ghost" disabled={isImporting} onClick={onBack}>
            Back
          </Button>
          <Button
            disabled={isImporting}
            aria-busy={isImporting}
            onClick={() => {
              void handleImport();
            }}
          >
            {isImporting ? "Importing..." : "Import"}
          </Button>
        </>
      }
    />
  );
}
