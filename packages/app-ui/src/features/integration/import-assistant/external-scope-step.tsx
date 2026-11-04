import type { ExternalScopeId } from "@recount/kernel";
import type {
  ImportPreview,
  ImportSourceCredentials,
  ExternalScope,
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

/** The credentials that name the chosen external scope, with what it holds. */
export interface ExternalScopePreview<
  Credentials extends ImportSourceCredentials,
> {
  readonly credentials: Credentials;
  readonly preview: ImportPreview;
}

interface ExternalScopeStepProps<Credentials extends ImportSourceCredentials> {
  sourceLabel: string;
  /** The source's own word for its external scope, such as "Workspace". */
  scopeLabel: string;
  externalScopes: ReadonlyArray<ExternalScope>;
  /** The external scope chosen before going back to this step. */
  externalScopeId: ExternalScopeId | null;
  /** Names the chosen external scope in the source's credentials. */
  credentialsFor: (externalScopeId: ExternalScopeId) => Credentials;
  onBack: () => void;
  onContinue: (externalScope: ExternalScopePreview<Credentials>) => void;
}

/** Chooses the external scope to import, for sources whose credentials reach several. */
export function ExternalScopeStep<Credentials extends ImportSourceCredentials>({
  sourceLabel,
  scopeLabel,
  externalScopes,
  externalScopeId: chosenExternalScopeId,
  credentialsFor,
  onBack,
  onContinue,
}: ExternalScopeStepProps<Credentials>) {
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

  const handleContinue = async (selectedExternalScopeId: ExternalScopeId) => {
    const credentials = credentialsFor(selectedExternalScopeId);

    const exit = await previewImport({ credentials });

    exitToast(exit, { failure: `Couldn't read ${sourceLabel}` });

    if (Exit.isSuccess(exit)) {
      onContinue({ credentials, preview: exit.value });
    }
  };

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
