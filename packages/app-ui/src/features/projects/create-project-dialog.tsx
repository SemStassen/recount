import {
  Project,
  projectDefaults,
  CreateProjectCommand,
} from "@recount/domain/project";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogFooter,
  DialogBody,
  DialogContent,
  DialogClose,
  DialogTitle,
  DialogTrigger,
} from "@recount/ui/dialog";
import { Icons } from "@recount/ui/icons";
import { revalidateLogic } from "@tanstack/react-form";
import { Exit, Schema } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { useDialogHandle } from "#hooks/use-dialog-handle.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { appRuntime } from "#runtime/runtime.ts";
import { usePushCommands } from "#sync/use-push-commands.ts";

interface CreateProjectDialogProps {
  readonly onCreated: (projectId: ProjectId) => void;
}

const CreateProjectForm = Schema.Struct({
  name: Project.fields.name,
  isBillable: Project.fields.isBillable,
});

export function CreateProjectDialog({ onCreated }: CreateProjectDialogProps) {
  const handle = useDialogHandle();
  const exitToast = useExitToast();

  const { pushCommands } = usePushCommands();

  const defaultValues: typeof CreateProjectForm.Encoded = {
    name: "",
    isBillable: projectDefaults.isBillable,
  };

  const form = useAppForm({
    formId: "create-project",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(CreateProjectForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(CreateProjectForm)(value)
      );

      const command = CreateProjectCommand.make({ input });
      const exit = await pushCommands([command]);

      exitToast(exit, {
        failure: "Couldn't create project",
        errorMessages: {
          "client/ClientNotFoundError": "The selected client no longer exists.",
          "project/ClientNotAssignableError":
            "Archived clients can't be assigned to projects.",
        },
      });

      if (Exit.isSuccess(exit)) {
        handle.close();
        onCreated(command.input.id);
      }
    },
  });

  return (
    <Dialog handle={handle}>
      <DialogTrigger
        render={
          <Button>
            <Icons.Plus />
            New project
          </Button>
        }
      />
      <DialogContent>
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
      </DialogContent>
    </Dialog>
  );
}
