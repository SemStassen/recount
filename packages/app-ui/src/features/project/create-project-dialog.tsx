import {
  Project,
  projectDefaults,
  CreateProjectCommand,
} from "@recount/domain/project";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  createDialogHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { Exit, Schema, Effect } from "effect";

import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { workspaceRoute } from "#lib/workspace-route.ts";
import { navigateTo, showExitToast } from "#runtime/action-services.ts";
import { pushCommands } from "#sync/command-outbox.ts";

export const createProjectDialogHandle = createDialogHandle();

const CreateProjectForm = Schema.Struct({
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
});

export function CreateProjectDialog() {
  const { workspaceSlug } = workspaceRoute.useParams();

  const form = useAppForm({
    formId: "create-project",
    schema: CreateProjectForm,
    defaultValues: {
      name: "",
      isBillable: projectDefaults.isBillable,
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const command = CreateProjectCommand.make({ input: value });
      const exit = yield* Effect.exit(pushCommands([command]));

      yield* showExitToast(exit, {
        failure: "Couldn't create project",
        errorMessages: {
          "client/ClientNotFoundError": "The selected client no longer exists.",
          "project/ClientNotAssignableError":
            "Archived clients can't be assigned to projects.",
        },
      });

      if (Exit.isSuccess(exit)) {
        createProjectDialogHandle.close();
        yield* navigateTo({
          to: "/$workspaceSlug/projects/$projectId",
          params: { workspaceSlug, projectId: command.input.id },
        });
      }
    }),
  });

  return (
    <Dialog handle={createProjectDialogHandle}>
      <AppDialogContent>
        <form.AppForm>
          <form.Form>
            <DialogHeader>
              <DialogTitle>New project</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <form.AppField
                name="name"
                children={(field) => (
                  <field.Input
                    label={{ children: "Name" }}
                    input={{ type: "text" }}
                  />
                )}
              />
              <form.AppField
                name="isBillable"
                children={(field) => (
                  <field.Switch label={{ children: "Billable" }} />
                )}
              />
            </DialogBody>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost">Cancel</Button>} />
              <form.SubmitButton variant="primary">
                Create project
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </form.AppForm>
      </AppDialogContent>
    </Dialog>
  );
}
