import type { ExternalScopeId } from "@recount/kernel";
import type {
  ImportPreview,
  ImportSourceCredentials,
  ImportWorkspace,
} from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Field, FieldLabel } from "@recount/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { Exit } from "effect";
import { useState } from "react";

import { previewImportMutation } from "#atoms/integrations.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";

import { AssistantStep } from "./assistant-step.tsx";

/** The credentials that name the chosen workspace, with what the workspace holds. */
export interface WorkspacePreview<Credentials extends ImportSourceCredentials> {
  readonly credentials: Credentials;
  readonly preview: ImportPreview;
}

interface WorkspaceStepProps<Credentials extends ImportSourceCredentials> {
  sourceLabel: string;
  workspaces: ReadonlyArray<ImportWorkspace>;
  /** The workspace chosen before going back to this step. */
  workspaceId: ExternalScopeId | null;
  /** Names the chosen workspace in the source's credentials. */
  credentialsFor: (workspaceId: ExternalScopeId) => Credentials;
  onBack: () => void;
  onContinue: (workspace: WorkspacePreview<Credentials>) => void;
}

/** Chooses the workspace to import, for sources whose credentials reach several. */
export function WorkspaceStep<Credentials extends ImportSourceCredentials>({
  sourceLabel,
  workspaces,
  workspaceId: chosenWorkspaceId,
  credentialsFor,
  onBack,
  onContinue,
}: WorkspaceStepProps<Credentials>) {
  const exitToast = useExitToast();

  const [previewImportResult, previewImport] = useWorkspaceAtom(
    previewImportMutation,
    { mode: "promiseExit" }
  );

  // With one workspace there is nothing to choose, so it starts selected.
  const [workspaceId, setWorkspaceId] = useState<ExternalScopeId | null>(
    chosenWorkspaceId ??
      (workspaces.length === 1
        ? (workspaces[0]?.externalScopeId ?? null)
        : null)
  );

  const handleContinue = async (selectedWorkspaceId: ExternalScopeId) => {
    const credentials = credentialsFor(selectedWorkspaceId);

    const exit = await previewImport({ credentials });

    exitToast(exit, { failure: `Couldn't read ${sourceLabel}` });

    if (Exit.isSuccess(exit)) {
      onContinue({ credentials, preview: exit.value });
    }
  };

  const items = workspaces.map((workspace) => ({
    value: workspace.externalScopeId,
    label: workspace.name,
  }));

  return (
    <AssistantStep
      title="Workspace"
      description={`Choose the ${sourceLabel} workspace to import from.`}
      actions={
        <>
          <Button
            variant="ghost"
            disabled={previewImportResult.waiting}
            onClick={onBack}
          >
            Back
          </Button>
          <Button
            disabled={workspaceId === null || previewImportResult.waiting}
            aria-busy={previewImportResult.waiting}
            onClick={() => {
              if (workspaceId !== null) {
                void handleContinue(workspaceId);
              }
            }}
          >
            Continue
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel>Workspace</FieldLabel>
        <Select
          items={items}
          value={workspaceId}
          onValueChange={setWorkspaceId}
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose a workspace" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <SelectItemText>{item.label}</SelectItemText>
                <SelectItemIndicator />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </AssistantStep>
  );
}
