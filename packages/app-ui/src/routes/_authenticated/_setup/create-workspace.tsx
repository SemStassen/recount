import { useAtomSet } from "@effect/atom-react";
import { Workspace } from "@recount/domain/workspace";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Input } from "@recount/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { useToastManager } from "@recount/ui/toast";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { createWorkspaceMutation } from "#atoms/workspaces.ts";
import { useAppForm, FormField } from "#components/app-form.tsx";
import { failureMessage } from "#lib/failure-message.ts";
import { appRuntime, track } from "#runtime/runtime.ts";

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replaceAll(/\p{Mark}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");
}

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/create-workspace"
)({
  component: RouteComponent,
});

const CreateWorkspaceForm = Schema.Struct({
  name: Workspace.fields.name,
  slug: Workspace.fields.slug,
});

function RouteComponent() {
  const { auth } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const toastManager = useToastManager();

  const createWorkspace = useAtomSet(createWorkspaceMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof CreateWorkspaceForm.Encoded = {
    name: "",
    slug: "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(CreateWorkspaceForm),
    },
    onSubmit: async ({ value }) => {
      const input = await appRuntime.runPromise(
        Schema.decodeEffect(CreateWorkspaceForm)(value)
      );

      const exit = await createWorkspace(input);

      Exit.match(exit, {
        onSuccess: (workspace) => {
          track({ name: "workspace_created" });
          void navigate({
            to: "/$workspaceSlug",
            params: {
              workspaceSlug: workspace.slug,
            },
          });
        },
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't create workspace",
            description: failureMessage(cause, {
              "rpc/v1/WorkspaceSlugTakenError":
                "That slug is already in use. Choose a different one.",
            }),
          });
        },
      });
    },
  });

  return (
    <div {...stylex.props(styles.root)}>
      {auth.session.lastActiveWorkspaceId != null && (
        <Button
          nativeButton={false}
          variant="ghost"
          xstyle={styles.returnButton}
          render={
            <Link to="/">
              <Icons.ChevronLeft /> Back to Recount
            </Link>
          }
        />
      )}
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
                    name={field.name}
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
          <form.AppForm>
            <form.SubmitButton size="xl">Create workspace</form.SubmitButton>
          </form.AppForm>
        </form>
      </div>
    </div>
  );
}

const styles = stylex.create({
  root: {
    paddingBlock: $spacing[12],
    display: "flex",
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
  returnButton: {
    position: "absolute",
    left: $spacing[3],
    top: $spacing[3],
  },
  content: {
    gap: $spacing[3],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    marginTop: "max(0px, 50svh - 240px)",
  },
  title: {
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
    textAlign: "center",
  },
  form: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
});
