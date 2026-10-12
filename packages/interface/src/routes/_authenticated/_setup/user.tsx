import { User } from "@recount/modules/identity";
import { Button } from "@recount/ui/button";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute } from "@tanstack/react-router";
import { Effect, Schema } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { useResumeNavigation } from "#lib/return-navigation.ts";
import { BetterAuthClient } from "#lib/services/better-auth.ts";
import { appRuntime } from "#lib/services/runtime.ts";

export const Route = createFileRoute("/_authenticated/user")({
  component: RouteComponent,
});

const updateUserSchema = Schema.Struct({
  fullName: User.fields.fullName,
});

function RouteComponent() {
  const resumeNavigation = useResumeNavigation();

  const defaultValues: typeof updateUserSchema.Encoded = {
    fullName: "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(updateUserSchema),
    },
    onSubmit: async ({ value }) => {
      await appRuntime.runPromise(
        Effect.gen(function* () {
          const input = yield* Schema.decodeEffect(updateUserSchema)(value);

          const auth = yield* BetterAuthClient;

          yield* auth.use(
            async (client) =>
              await client.updateUser({
                name: input.fullName,
              })
          );
        })
      );

      await resumeNavigation();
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
          <Button size="xl" type="submit">
            Confirm
          </Button>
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
