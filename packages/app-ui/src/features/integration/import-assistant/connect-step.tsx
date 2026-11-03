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

interface ConnectStepProps {
  source: ImportSource;
  sourceLabel: string;
  credentials: typeof ApiKeyCredentialsValue.Type | null;
  onBack: () => void;
  onConnected: (
    credentials: typeof ApiKeyCredentialsValue.Type,
    preview: ImportPreview
  ) => void;
}

export function ConnectStep({
  source,
  sourceLabel,
  credentials,
  onBack,
  onConnected,
}: ConnectStepProps) {
  const toastManager = useToastManager();

  const previewImport = useWorkspaceAtomSet(previewImportMutation, {
    mode: "promiseExit",
  });

  const formId = `import-${source}-connect`;

  // Early signs in with a key pair, the other sources with a key alone.
  const hasApiSecret = source === "early";
  const credentialsLabel = hasApiSecret ? "API key and secret" : "API key";

  const defaultValues: typeof ApiKeyCredentialsValue.Encoded = hasApiSecret
    ? {
        apiKey: credentials?.apiKey ?? "",
        apiSecret: credentials?.apiSecret ?? "",
      }
    : { apiKey: credentials?.apiKey ?? "" };

  const form = useAppForm({
    formId,
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(ApiKeyCredentialsValue),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(ApiKeyCredentialsValue)(value)
      );

      const exit = await previewImport({
        provider: source,
        credentials: Redacted.make(input),
      });

      Exit.match(exit, {
        onSuccess: (preview) => {
          onConnected(input, preview);
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: `Couldn't connect to ${sourceLabel}`,
            description: failureMessage(cause, {
              BadRequest: `Check the ${credentialsLabel} and try again.`,
            }),
          });
        },
      });
    },
  });

  return (
    <AssistantStep
      title={`Connect ${sourceLabel}`}
      description={`Your ${sourceLabel} ${credentialsLabel} ${hasApiSecret ? "are" : "is"} only used for this import and not saved.`}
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
        {hasApiSecret && (
          <form.AppField
            name="apiSecret"
            children={(field) => (
              <field.Input
                label={{ children: "API secret" }}
                input={{ type: "password", autoComplete: "off" }}
              />
            )}
          />
        )}
      </Form>
    </AssistantStep>
  );
}
