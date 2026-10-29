import type { ImportSource } from "@recount/domain/integrations";
import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Redacted, Schema } from "effect";

import { previewImportMutation } from "#atoms/integrations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantStep } from "./assistant-step.tsx";

const ConnectSchema = Schema.Struct({
  apiKey: ApiKeyCredentialsValue.fields.apiKey,
});

interface ConnectStepProps {
  source: ImportSource;
  sourceLabel: string;
  apiKey: string;
  onBack: () => void;
  onConnected: (apiKey: string, preview: ImportPreview) => void;
}

export function ConnectStep({
  source,
  sourceLabel,
  apiKey,
  onBack,
  onConnected,
}: ConnectStepProps) {
  const toastManager = useToastManager();

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = `import-${source}-connect`;

  const defaultValues: typeof ConnectSchema.Encoded = { apiKey };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ConnectSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(ConnectSchema)(value)
      );

      const exit = await previewImport({
        provider: source,
        credentials: Redacted.make({ apiKey: input.apiKey }),
      });

      Exit.match(exit, {
        onSuccess: (preview) => {
          onConnected(input.apiKey, preview);
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: `Couldn't connect to ${sourceLabel}`,
            description: failureMessage(cause, {
              BadRequest: "Check the API key and try again.",
            }),
          });
        },
      });
    },
  });

  return (
    <AssistantStep
      title={`Connect ${sourceLabel}`}
      description={`Your ${sourceLabel} API key is only used for this import and isn't saved.`}
      actions={
        <>
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <form.AppForm>
            {/* The actions sit outside the form to stay pinned below the scrolling body, so the button submits the form by id. */}
            <form.SubmitButton form={formId}>Continue</form.SubmitButton>
          </form.AppForm>
        </>
      }
    >
      <Form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.AppField
          name="apiKey"
          children={(field) => (
            <field.Input
              label={{ children: "API key" }}
              input={{ type: "password", autoComplete: "off" }}
            />
          )}
        />
      </Form>
    </AssistantStep>
  );
}
