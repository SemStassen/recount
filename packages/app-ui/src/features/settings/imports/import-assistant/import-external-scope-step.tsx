import type {
  ExternalScope,
  ImportSourceCredentials,
} from "@recount/domain/connector";
import type { ImportPreview } from "@recount/domain/import";
import type { ExternalScopeId } from "@recount/kernel";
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

import { previewImportMutation } from "#atoms/import.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useWorkspaceAtom } from "#hooks/use-workspace-atom.ts";

import { ImportAssistantStep } from "./import-assistant-step.tsx";

export interface ExternalScopePreview<
  Credentials extends ImportSourceCredentials,
> {
  readonly credentials: Credentials;
  readonly preview: ImportPreview;
}

interface ImportExternalScopeStepProps<
  Credentials extends ImportSourceCredentials,
> {
  sourceLabel: string;
  /** The source's own word for its external scope, such as "Workspace". */
  scopeLabel: string;
  externalScopes: ReadonlyArray<ExternalScope>;
  externalScopeId: ExternalScopeId | null;
  credentialsFor: (externalScopeId: ExternalScopeId) => Credentials;
  onBack: () => void;
  onContinue: (externalScopePreview: ExternalScopePreview<Credentials>) => void;
}

/** Chooses the external scope to import, for sources whose credentials reach several. */
export function ImportExternalScopeStep<
  Credentials extends ImportSourceCredentials,
>({
  sourceLabel,
  scopeLabel,
  externalScopes,
  externalScopeId: chosenExternalScopeId,
  credentialsFor,
  onBack,
  onContinue,
}: ImportExternalScopeStepProps<Credentials>) {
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
    <ImportAssistantStep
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

              const credentials = credentialsFor(externalScopeId);

              const exit = await previewImport({ credentials });

              exitToast(exit, {
                failure: `Couldn't read ${sourceLabel}`,
                errorMessages: {
                  "connector/ProviderCredentialsRejectedError":
                    "Go back and check the credentials, then try again.",
                },
              });

              if (Exit.isSuccess(exit)) {
                onContinue({ credentials, preview: exit.value });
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
    </ImportAssistantStep>
  );
}
