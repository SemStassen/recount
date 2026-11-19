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
import { useState, useTransition } from "react";

import { previewImportMutation } from "#atoms/import.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useRunEffect } from "#hooks/use-run-effect.ts";
import { useWorkspaceId } from "#hooks/use-workspace-id.ts";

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
  const workspaceId = useWorkspaceId();
  const runEffect = useRunEffect();
  const exitToast = useExitToast();
  const [isPending, startTransition] = useTransition();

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
          <Button variant="ghost" disabled={isPending} onClick={onBack}>
            Back
          </Button>
          <Button
            disabled={externalScopeId === null || isPending}
            aria-busy={isPending}
            onClick={() => {
              if (externalScopeId === null) {
                return;
              }

              const credentials = credentialsFor(externalScopeId);

              startTransition(async () => {
                const exit = await runEffect(
                  previewImportMutation(workspaceId, { credentials })
                );

                exitToast(exit, { failure: `Couldn't read ${sourceLabel}` });

                if (Exit.isSuccess(exit)) {
                  onContinue({ credentials, preview: exit.value });
                }
              });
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
