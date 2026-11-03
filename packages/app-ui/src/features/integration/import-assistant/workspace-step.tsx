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

/** The workspace of the source that the import reads, with what it holds. */
export interface WorkspacePreview {
  readonly externalScopeId: ExternalScopeId;
  readonly preview: ImportPreview;
}

interface WorkspaceStepProps {
  sourceLabel: string;
  credentials: ImportSourceCredentials;
  workspaces: ReadonlyArray<ImportWorkspace>;
  /** The workspace chosen before going back to this step. */
  externalScopeId: ExternalScopeId | null;
  onBack: () => void;
  onContinue: (workspace: WorkspacePreview) => void;
}

export function WorkspaceStep({
  sourceLabel,
  credentials,
  workspaces,
  externalScopeId: chosenExternalScopeId,
  onBack,
  onContinue,
}: WorkspaceStepProps) {
  const exitToast = useExitToast();

  const [previewImportResult, previewImport] = useWorkspaceAtom(
    previewImportMutation,
    { mode: "promiseExit" }
  );

  // With one workspace there is nothing to choose, so it starts selected.
  const [externalScopeId, setExternalScopeId] =
    useState<ExternalScopeId | null>(
      chosenExternalScopeId ??
        (workspaces.length === 1
          ? (workspaces[0]?.externalScopeId ?? null)
          : null)
    );

  const handleContinue = async (selectedExternalScopeId: ExternalScopeId) => {
    const exit = await previewImport({
      credentials,
      externalScopeId: selectedExternalScopeId,
    });

    exitToast(exit, { failure: `Couldn't read ${sourceLabel}` });

    if (Exit.isSuccess(exit)) {
      onContinue({
        externalScopeId: selectedExternalScopeId,
        preview: exit.value,
      });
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
            disabled={externalScopeId === null || previewImportResult.waiting}
            aria-busy={previewImportResult.waiting}
            onClick={() => {
              if (externalScopeId !== null) {
                void handleContinue(externalScopeId);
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
          value={externalScopeId}
          onValueChange={setExternalScopeId}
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
