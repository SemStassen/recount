import { User } from "@recount/domain/identity";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Effect, Exit, Schema } from "effect";

import { useAppForm } from "#components/app-form.tsx";
import { useResumeNavigation } from "#hooks/use-resume-navigation.ts";
import { navigateTo, showExitToast } from "#runtime/action-services.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";

const UpdateUserForm = Schema.Struct({
  fullName: User.fields.fullName,
});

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

export function UserSetupPage() {
  const resumeNavigation = useResumeNavigation();

  const form = useAppForm({
    outsideWorkspace: true,
    schema: UpdateUserForm,
    defaultValues: {
      fullName: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const exit = yield* Effect.exit(
        Effect.gen(function* () {
          const betterAuthClient = yield* BetterAuthClient;

          yield* betterAuthClient.use(
            async (client) =>
              await client.updateUser({
                name: value.fullName,
              })
          );
        })
      );

      yield* showExitToast(exit, { failure: "Couldn't save your name" });

      if (Exit.isSuccess(exit)) {
        yield* navigateTo(resumeNavigation);
      }
    }),
  });

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.content)}>
        <h1 {...stylex.props(styles.title)}>Tell us about you</h1>
        <form.AppForm>
          <form.Form {...stylex.props(styles.form)}>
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
            <form.SubmitButton size="xl">Confirm</form.SubmitButton>
          </form.Form>
        </form.AppForm>
      </div>
    </div>
  );
}
