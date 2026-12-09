import { User } from "@recount/domain/identity";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Effect, Schema } from "effect";

import {
  AppEntryLayout,
  AppEntryLayoutContent,
} from "#components/app-entry-layout.tsx";
import { useUserForm } from "#components/app-form.tsx";
import { useResumeNavigationOptions } from "#hooks/use-resume-navigation-options.ts";
import { AuthClient } from "#runtime/auth-client.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const UpdateUserForm = Schema.Struct({
  fullName: User.fields.fullName,
});

const styles = stylex.create({
  content: {
    gap: $spacing[3],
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
  const resumeNavigation = useResumeNavigationOptions();

  const form = useUserForm({
    schema: UpdateUserForm,
    defaultValues: {
      fullName: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const authClient = yield* AuthClient;

      yield* withExitToast(
        authClient.use(
          async (client) =>
            await client.updateUser({
              name: value.fullName,
            })
        ),
        { failure: "Couldn't save your name" }
      );

      yield* navigateTo(resumeNavigation);
    }),
  });

  return (
    <AppEntryLayout>
      <AppEntryLayoutContent xstyle={styles.content}>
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
      </AppEntryLayoutContent>
    </AppEntryLayout>
  );
}
