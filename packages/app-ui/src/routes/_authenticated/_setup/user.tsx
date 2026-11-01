import { User } from "@recount/domain/identity";
import { useToastManager } from "@recount/ui/toast";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Effect, Exit, Schema } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { sharedFailureMessage } from "#lib/failure-message.ts";
import { useResumeNavigation } from "#lib/return-navigation.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute("/_authenticated/user")({
  component: RouteComponent,
});

const UpdateUserForm = Schema.Struct({
  fullName: User.fields.fullName,
});

function RouteComponent() {
  const resumeNavigation = useResumeNavigation();
  const toastManager = useToastManager();

  const defaultValues: typeof UpdateUserForm.Encoded = {
    fullName: "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateUserForm),
    },
    onSubmit: async ({ value }) => {
      const exit = await appRuntime.runPromiseExit(
        Effect.gen(function* () {
          const input = yield* Schema.decodeEffect(UpdateUserForm)(value);

          const betterAuthClient = yield* BetterAuthClient;

          yield* betterAuthClient.use(
            async (client) =>
              await client.updateUser({
                name: input.fullName,
              })
          );
        })
      );

      await Exit.match(exit, {
        onSuccess: resumeNavigation,
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't save your name",
            description: sharedFailureMessage(cause),
          });
        },
      });
    },
  });

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.content)}>
        <h1 {...stylex.props(styles.title)}>Tell us about you</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
          {...stylex.props(styles.form)}
        >
          <form.AppField
            name="fullName"
            children={(field) => (
              <field.Input
                label={{ children: "Full Name" }}
                input={{
                  size: "xl",
                  type: "text",
                }}
              />
            )}
          />
          <form.AppForm>
            <form.SubmitButton size="xl">Confirm</form.SubmitButton>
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
