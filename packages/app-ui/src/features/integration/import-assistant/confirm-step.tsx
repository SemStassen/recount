import type { IntegrationProvider } from "@recount/domain/integrations";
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
import { pluralize } from "./pluralize.ts";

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
          title: `Imported ${pluralize(result.imported, "project")}`,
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

  const projects = pluralize(plan.externalProjectIds.length, "project");

  return (
    <AssistantStep
      title="Confirm"
      description={
        newClientCount === 0
          ? `Import ${projects}.`
          : `Import ${projects} and create ${pluralize(newClientCount, "client")}.`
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
