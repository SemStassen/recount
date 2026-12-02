import type {
  ExternalScope,
  ImportSourceCredentials,
} from "@recount/domain/connector";
import type { ImportPreview } from "@recount/domain/import";
import { ExternalScopeId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect, Exit, Schema } from "effect";

import { previewImportRequest } from "#atoms/import.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { showExitToast } from "#runtime/ui-services.ts";

import { ImportAssistantStep } from "./import-assistant-step.tsx";

const ChooseExternalScopeForm = Schema.Struct({
  externalScopeId: Schema.NullOr(Schema.toType(ExternalScopeId)),
});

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
  const formId = "import-external-scope";

  const form = useWorkspaceForm({
    formId,
    schema: ChooseExternalScopeForm,
    defaultValues: {
      // With one external scope there is nothing to choose, so it starts selected.
      externalScopeId:
        chosenExternalScopeId ??
        (externalScopes.length === 1
          ? (externalScopes[0]?.externalScopeId ?? null)
          : null),
    },
    onSubmit: Effect.fnUntraced(function* ({ value: { externalScopeId } }) {
      if (externalScopeId === null) {
        return;
      }

      const credentials = credentialsFor(externalScopeId);
      const exit = yield* Effect.exit(previewImportRequest({ credentials }));

      yield* showExitToast(exit, {
        failure: `Couldn't read ${sourceLabel}`,
        errorMessages: {
          "connector/ProviderCredentialsRejectedError":
            "Go back and check the credentials, then try again.",
        },
      });

      if (Exit.isSuccess(exit)) {
        onContinue({ credentials, preview: exit.value });
      }
    }),
  });

  return (
    <form.AppForm>
      <ImportAssistantStep
        title={scopeLabel}
        description={`Choose the ${sourceLabel} ${scopeLabel.toLowerCase()} to import from.`}
        actions={
          <>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  variant="ghost"
                  disabled={isSubmitting}
                  onClick={onBack}
                >
                  Back
                </Button>
              )}
            </form.Subscribe>
            <form.Subscribe
              selector={(state) => state.values.externalScopeId === null}
            >
              {(isUnchosen) => (
                <form.SubmitButton form={formId} disabled={isUnchosen}>
                  Continue
                </form.SubmitButton>
              )}
            </form.Subscribe>
          </>
        }
      >
        <form.Form id={formId}>
          <form.AppField
            name="externalScopeId"
            children={(field) => (
              <field.Select
                label={{ children: scopeLabel }}
                select={{
                  items: externalScopes.map((externalScope) => ({
                    value: externalScope.externalScopeId,
                    label: externalScope.name,
                  })),
                  placeholder: `Choose a ${scopeLabel.toLowerCase()}`,
                }}
              />
            )}
          />
        </form.Form>
      </ImportAssistantStep>
    </form.AppForm>
  );
}
