import { plural } from "@recount/kernel";
import type {
  ImportSelection,
  ImportSourceCredentials,
} from "@recount/protocol/rpc";
import { ClientImport } from "@recount/protocol/rpc";
import { Button } from "@recount/ui/button";
import { Effect, Exit, Schema } from "effect";

import { applyImportMutation } from "#atoms/import.ts";
import { useAppForm } from "#components/app-form.tsx";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { showExitToast, Toasts } from "#runtime/action-services.ts";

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
  const navigate = workspaceRoute.useNavigate();
  const formId = "import-confirm";

  const form = useAppForm({
    formId,
    schema: ApplyImportForm,
    defaultValues: {},
    onSubmit: Effect.fnUntraced(function* () {
      const exit = yield* Effect.exit(
        applyImportMutation({ credentials, ...selection })
      );

      yield* showExitToast(exit, {
        failure: "Couldn't import",
        errorMessages: {
          BadRequest: "Go back and check the credentials, then try again.",
        },
      });

      if (Exit.isFailure(exit)) {
        return;
      }

      const toasts = yield* Toasts;

      yield* toasts.add({
        type: "success",
        title: plural(exit.value.imported, {
          one: "Imported 1 project",
          other: `Imported ${exit.value.imported} projects`,
        }),
      });
      yield* Effect.promise(async () => {
        await navigate({ to: "/$workspaceSlug/projects" });
      });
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
            <Button variant="ghost" onClick={onBack}>
              Back
            </Button>
            <form.SubmitButton form={formId}>Import</form.SubmitButton>
          </>
        }
      />
    </form.AppForm>
  );
}
