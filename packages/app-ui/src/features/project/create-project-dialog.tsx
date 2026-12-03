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
import { Effect, Schema } from "effect";

import { mutateWorkspace } from "#command/command-client.ts";
import { AppDialogContent } from "#components/app-dialog-content.tsx";
import { useWorkspaceForm } from "#components/app-form.tsx";
import { useIsMounted } from "#hooks/use-is-mounted.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const createProjectDialogHandle = createDialogHandle();

const CreateProjectForm = Schema.Struct({
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
});

function CreateProjectDialogForm() {
  const isMounted = useIsMounted();

  const form = useWorkspaceForm({
    formId: "create-project",
    schema: CreateProjectForm,
    defaultValues: {
      name: "",
      isBillable: projectDefaults.isBillable,
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const project = yield* withExitToast(
        mutateWorkspace(CreateProjectCommand.make(value)),
        {
          success: () =>
            isMounted()
              ? undefined
              : { type: "success", title: "Project created" },
          failure: "Couldn't create project",
          errorMessages: {
            "client/ClientNotFoundError":
              "The selected client no longer exists.",
            "project/ClientNotAssignableError":
              "Archived clients can't be assigned to projects.",
          },
        }
      );

      if (!isMounted()) {
        return;
      }

      createProjectDialogHandle.close();

      yield* navigateTo({
        from: "/$workspaceSlug",
        to: "/$workspaceSlug/projects/$projectId",
        params: { projectId: project.id },
      });
    }),
  });

  return (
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
  );
}

export function CreateProjectDialog() {
  return (
    <Dialog handle={createProjectDialogHandle}>
      <AppDialogContent>
        <CreateProjectDialogForm />
      </AppDialogContent>
    </Dialog>
  );
}
