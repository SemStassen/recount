import { Project, projectDefaults } from "@recount/domain/project";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  DialogCreateHandle,
  DialogClose,
  DialogTitle,
} from "@recount/ui/dialog";
import { Form } from "@recount/ui/form";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { createProjectMutation } from "#atoms/projects.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime } from "#runtime/runtime.ts";

const workspaceRoute = getRouteApi(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug"
);

const createProjectSchema = Schema.Struct({
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
});

export const createProjectDialogHandle = DialogCreateHandle();

export function CreateProjectDialog() {
  const navigate = workspaceRoute.useNavigate();

  const toastManager = useToastManager();

  const createProject = useWorkspaceAtomSet(createProjectMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof createProjectSchema.Encoded = {
    name: "",
    isBillable: projectDefaults.isBillable,
  };

  const form = useAppForm({
    formId: "create-project",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(createProjectSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(createProjectSchema)(value)
      );

      const exit = await createProject(input);

      Exit.match(exit, {
        onSuccess: (project) => {
          createProjectDialogHandle.close();
          void navigate({
            to: "/$workspaceSlug/projects/$projectId",
            params: {
              projectId: project.id,
            },
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't create project",
            description: failureMessage(cause, {
              "rpc/v1/ClientNotFoundError":
                "The selected client no longer exists.",
              "rpc/v1/ClientNotAssignableError":
                "Archived clients can't be assigned to projects.",
            }),
          });
        },
      });
    },
  });

  return (
    <Dialog handle={createProjectDialogHandle}>
      <DialogContent>
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
        >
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
            <form.AppForm>
              <form.SubmitButton variant="primary">
                Create project
              </form.SubmitButton>
            </form.AppForm>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
