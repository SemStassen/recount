import { Project } from "@recount/modules/project";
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
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { createProjectMutation } from "#atoms/projects.ts";
import { useWorkspaceAtomSet } from "#atoms/workspace-scope.tsx";
import { useAppForm } from "#components/app-form.tsx";
import { appRuntime } from "#lib/services/runtime.ts";

const workspaceRoute = getRouteApi("/_app/_ready/$workspaceSlug");

const createProjectSchema = Schema.Struct({
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
});

export const createProjectDialogHandle = DialogCreateHandle();

export function CreateProjectDialog() {
  const navigate = workspaceRoute.useNavigate();

  const createProject = useWorkspaceAtomSet(createProjectMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof createProjectSchema.Encoded = {
    name: "",
    isBillable: true,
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

      const exit = await createProject({
        payload: {
          name: input.name,
          isBillable: input.isBillable,
        },
      });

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
        onFailure: () => {
          console.error("Create project failure");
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
            <Button type="submit" variant="primary">
              Create project
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
