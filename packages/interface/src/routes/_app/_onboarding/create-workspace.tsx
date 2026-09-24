import { useAtomSet } from "@effect/atom-react";
import { Slug } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Input } from "@recount/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import {
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Exit, Schema } from "effect";
import { NonEmptyString } from "effect/Schema";

import { createWorkspaceMutation } from "#atoms/workspaces.ts";
import { useAppForm, FormField } from "#components/app-form.tsx";
import { appRuntime } from "#lib/services/runtime.ts";
import { slugify } from "#lib/utils/slugify.ts";

export const Route = createFileRoute("/_app/_onboarding/create-workspace")({
  component: RouteComponent,
});

const createWorkspaceSchema = Schema.Struct({
  name: NonEmptyString,
  slug: Slug,
});

function RouteComponent() {
  const createWorkspace = useAtomSet(createWorkspaceMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof createWorkspaceSchema.Encoded = {
    name: "",
    slug: "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(createWorkspaceSchema),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(createWorkspaceSchema)(value)
      );

      const exit = await createWorkspace({ payload: input });

      Exit.match(exit, {
        onSuccess: (workspace) => {
          Route.redirect({
            to: "/$workspaceSlug",
            params: {
              workspaceSlug: workspace.slug,
            },
          });
        },
        onFailure: () => {
          console.error("Error creating workspace");
        },
      });
    },
  });

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.content)}>
        <h1 {...stylex.props(styles.title)}>Create a workspace</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
          {...stylex.props(styles.form)}
        >
          <form.AppField
            name="name"
            children={(field) => (
              <FormField label={{ children: "Name" }}>
                <Input
                  size="xl"
                  type="text"
                  value={field.state.value}
                  onChange={(event) => {
                    const name = event.target.value;
                    field.handleChange(name);

                    if (form.getFieldMeta("slug")?.isDirty !== true) {
                      form.setFieldValue("slug", slugify(name), {
                        dontUpdateMeta: true,
                      });
                    }
                  }}
                  onBlur={field.handleBlur}
                />
              </FormField>
            )}
          />
          <form.AppField
            name="slug"
            children={(field) => (
              <FormField
                label={{
                  children: "Slug",
                }}
              >
                <InputGroup size="xl">
                  <InputGroupAddon>
                    <InputGroupText>recount.dev/</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={field.state.value}
                    onChange={(e) => {
                      field.handleChange(e.target.value);
                    }}
                    onBlur={field.handleBlur}
                  />
                </InputGroup>
              </FormField>
            )}
          />
          <Button size="xl" type="submit">
            Create workspace
          </Button>
        </form>
      </div>
    </div>
  );
}

const styles = stylex.create({
  root: {
    paddingBlock: spacingVars[12],
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
  content: {
    gap: spacingVars[3],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    marginTop: "max(0px, 50svh - 240px)",
  },
  title: {
    fontSize: fontSizeVars.lg,
    fontWeight: fontWeightVars.medium,
    textAlign: "center",
  },
  form: {
    gap: spacingVars[3],
    display: "flex",
    flexDirection: "column",
  },
});
