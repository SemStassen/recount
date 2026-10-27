import { ApiKeyCredentialsValue } from "@recount/domain/integrations";
import type { ImportPreview } from "@recount/protocol/rpc/v1";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import { previewImportMutation } from "#atoms/integrations.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { AssistantStep } from "./assistant-step.tsx";
import type { ImportSource } from "./import-sources.ts";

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

  const form = useAppForm({
    formId: `import-${source}-connect`,
    defaultValues: { apiKey } satisfies typeof ConnectSchema.Encoded,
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
        credentials: { apiKey: input.apiKey },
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
    <Form
      xstyle={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <AssistantStep
        title={`Connect ${sourceLabel}`}
        description={`Your ${sourceLabel} API key is only used for this import and isn't saved.`}
        actions={
          <>
            <Button variant="ghost" onClick={onBack}>
              Back
            </Button>
            <form.AppForm>
              <form.SubmitButton>Continue</form.SubmitButton>
            </form.AppForm>
          </>
        }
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
      </AssistantStep>
    </Form>
  );
}

const styles = stylex.create({
  // The form spans the body and the actions, so it takes the step's place in the card.
  form: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
  },
});
