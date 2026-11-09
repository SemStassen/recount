import type { ExternalScopeId } from "@recount/kernel";
import type {
  ExternalScope,
  ExternalScopeListCredentials,
  ImportPreview,
  ImportSourceCredentials,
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

import { previewImportMutation } from "#atoms/imports.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/workspace-atoms.ts";

import { AssistantStep } from "./assistant-step.tsx";

interface ExternalScopeStepProps {
  sourceLabel: string;
  /** The source's own word for its external scope, such as "Workspace". */
  scopeLabel: string;
  credentials: ExternalScopeListCredentials;
  externalScopes: ReadonlyArray<ExternalScope>;
  /** The external scope chosen before going back to this step. */
  externalScopeId: ExternalScopeId | null;
  onBack: () => void;
  /** Gets the credentials that name the chosen external scope, with what it holds. */
  onContinue: (
    credentials: ImportSourceCredentials & {
      readonly externalScopeId: ExternalScopeId;
    },
    preview: ImportPreview
  ) => void;
}

/** Chooses the external scope to import, for sources whose credentials reach several. */
export function ExternalScopeStep({
  sourceLabel,
  scopeLabel,
  credentials: externalScopeListCredentials,
  externalScopes,
  externalScopeId: chosenExternalScopeId,
  onBack,
  onContinue,
}: ExternalScopeStepProps) {
  const exitToast = useExitToast();

  const [previewImportResult, previewImport] = useWorkspaceAtom(
    previewImportMutation,
    { mode: "promiseExit" }
  );

  // With one external scope there is nothing to choose, so it starts selected.
  const [externalScopeId, setExternalScopeId] =
    useState<ExternalScopeId | null>(
      chosenExternalScopeId ??
        (externalScopes.length === 1
          ? (externalScopes[0]?.externalScopeId ?? null)
          : null)
    );

  const items = externalScopes.map((externalScope) => ({
    value: externalScope.externalScopeId,
    label: externalScope.name,
  }));

  return (
    <AssistantStep
      title={scopeLabel}
      description={`Choose the ${sourceLabel} ${scopeLabel.toLowerCase()} to import from.`}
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
            onClick={async () => {
              if (externalScopeId === null) {
                return;
              }

              const credentials = {
                ...externalScopeListCredentials,
                externalScopeId,
              };

              const exit = await previewImport({ credentials });

              exitToast(exit, { failure: `Couldn't read ${sourceLabel}` });

              if (Exit.isSuccess(exit)) {
                onContinue(credentials, exit.value);
              }
            }}
          >
            Continue
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel>{scopeLabel}</FieldLabel>
        <Select
          items={items}
          value={externalScopeId}
          onValueChange={setExternalScopeId}
        >
          <SelectTrigger>
            <SelectValue placeholder={`Choose a ${scopeLabel.toLowerCase()}`} />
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
