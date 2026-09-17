import { useAtomSet } from "@effect/atom-react";
import type { WorkspaceId } from "@recount/kernel";
import { ProjectName } from "@recount/modules/project";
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
import { Exit, Schema } from "effect";

import { createProjectMutation } from "#/atoms/project-atoms.ts";
import { useAppForm } from "#/forms/app-form.tsx";
import { appRuntime } from "#/lib/services/runtime.ts";
import { workspaceRpc } from "#/lib/services/workspace-rpc.ts";

const createProjectSchema = Schema.Struct({
  name: ProjectName,
});

export const createProjectDialogHandle = DialogCreateHandle();

interface CreateProjectDialogProps {
  workspaceId: WorkspaceId;
}

export function CreateProjectDialog({ workspaceId }: CreateProjectDialogProps) {
  const rpc = workspaceRpc(workspaceId);

  const createProject = useAtomSet(createProjectMutation, {
    mode: "promiseExit",
  });

  const form = useAppForm({
    formId: "create-project",
    defaultValues: {
      name: "",
    },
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
        },
        headers: rpc.headers,
        reactivityKeys: rpc.reactivityKeys([]),
      });

      Exit.match(exit, {
        onSuccess: () => {
          createProjectDialogHandle.close();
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
