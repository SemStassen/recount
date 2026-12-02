import type { ImportSourceCredentials } from "@recount/domain/connector";
import { ApplyImportCommand, ClientImport } from "@recount/domain/import";
import type { ImportSelection } from "@recount/domain/import";
import { plural } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Effect, Exit, Schema } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { navigateTo, showExitToast } from "#runtime/ui-services.ts";

import { ImportAssistantStep } from "./import-assistant-step.tsx";

const ApplyImportForm = Schema.Struct({});

interface ImportConfirmStepProps {
  credentials: ImportSourceCredentials;
  selection: ImportSelection;
  onBack: () => void;
}

export function ImportConfirmStep({
  credentials,
  selection,
  onBack,
}: ImportConfirmStepProps) {
  const { workspaceSlug } = workspaceRoute.useParams();
  const formId = "import-confirm";

  const form = useWorkspaceForm({
    formId,
    schema: ApplyImportForm,
    defaultValues: {},
    onSubmit: Effect.fnUntraced(function* () {
      const exit = yield* Effect.exit(
        mutateWorkspace(ApplyImportCommand.make({ credentials, ...selection }))
      );

      yield* showExitToast(exit, {
        success: ({ imported }) => ({
          type: "success",
          title: plural(imported, {
            one: "Imported 1 project",
            other: `Imported ${imported} projects`,
          }),
        }),
        failure: "Couldn't import",
        errorMessages: {
          "connector/ProviderCredentialsRejectedError":
            "Go back and check the credentials, then try again.",
        },
      });

      if (Exit.isSuccess(exit)) {
        yield* navigateTo({
          to: "/$workspaceSlug/projects",
          params: { workspaceSlug },
        });
      }
    }),
  });

  const projectCount = selection.externalProjectIds.length;

  const projects = plural(projectCount, {
    one: "1 project",
    other: `${projectCount} projects`,
  });

  const newClientCount = Object.values(selection.clients).filter(
    ClientImport.isAnyOf(["Create"])
  ).length;

  return (
    <form.AppForm>
      <form.Form id={formId} />
      <ImportAssistantStep
        title="Confirm"
        description={
          newClientCount === 0
            ? `Import ${projects}.`
            : `Import ${projects} and create ${plural(newClientCount, { one: "1 client", other: `${newClientCount} clients` })}.`
        }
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
            <form.SubmitButton form={formId}>Import</form.SubmitButton>
          </>
        }
      />
    </form.AppForm>
  );
}
