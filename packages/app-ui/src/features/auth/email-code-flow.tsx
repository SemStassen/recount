import { User } from "@recount/domain/identity";
import type { EmailAddress } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { motionTransitions } from "@recount/ui/motion";
import {
  $fontFamily,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi, Link } from "@tanstack/react-router";
import { EMAIL_OTP_ERROR_CODES } from "better-auth/client/plugins";
import { Cause, Effect, Exit, Option, Schema, Struct } from "effect";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { useUserForm } from "#components/app-form.tsx";
import { useResumeNavigationOptions } from "#hooks/use-resume-navigation-options.ts";
import { sharedFailureMessage } from "#lib/failure-message.ts";
import { AuthClient, AuthClientError } from "#runtime/auth-client.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { showExitToast, withExitToast } from "#runtime/with-exit-toast.ts";

/**
 * Log in and sign up are one flow. Better Auth's email code sign-in creates the account
 * if it does not exist. The intent changes only the text and the link to the other flow.
 */
type EmailCodeIntent = "login" | "signup";

interface ChooseMethodStepProps {
  intent: EmailCodeIntent;
  onChooseEmail: () => void;
}

const authRoute = getRouteApi("/_auth");

const styles = stylex.create({
  root: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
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
  otp: {
    fontFamily: $fontFamily.monospace,
    textAlign: "center",
  },
  prompt: {
    fontSize: $fontSize.sm,
  },
});

function ChooseMethodStep({ intent, onChooseEmail }: ChooseMethodStepProps) {
  const search = authRoute.useSearch();

  return (
    <>
      <h1 {...stylex.props(styles.title)}>
        {intent === "login" ? "Log in to Recount" : "Create your workspace"}
      </h1>
      <Button size="xl" onClick={onChooseEmail}>
        Continue with email
      </Button>
      <p {...stylex.props(styles.prompt)}>
        {intent === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <Link to="/signup" search={search}>
              Sign up
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link to="/login" search={search}>
              Log in
            </Link>
          </>
        )}
      </p>
    </>
  );
}

const SendVerificationOtpForm = Schema.Struct({
  email: User.fields.email,
});

interface EnterEmailStepProps {
  backLabel: string;
  onEnterEmail: (submittedEmail: EmailAddress) => void;
  onBack: () => void;
}

function EnterEmailStep({
  backLabel,
  onEnterEmail,
  onBack,
}: EnterEmailStepProps) {
  const { email } = authRoute.useSearch();

  const form = useUserForm({
    schema: SendVerificationOtpForm,
    defaultValues: {
      email: email ?? "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const authClient = yield* AuthClient;

      yield* withExitToast(
        authClient.use(
          async (client) =>
            await client.emailOtp.sendVerificationOtp({
              email: value.email,
              type: "sign-in",
            })
        ),
        { failure: "Couldn't send a login code" }
      );

      onEnterEmail(value.email);
    }),
  });

  return (
    <>
      <h1 {...stylex.props(styles.title)}>What&apos;s your email address?</h1>
      <form.AppForm>
        <form.Form {...stylex.props(styles.form)}>
          <form.AppField
            name="email"
            children={(field) => (
              <field.Input
                label={{
                  children: "Enter your email",
                  xstyle: a11yStyles.visuallyHidden,
                }}
                input={{
                  size: "xl",
                  type: "email",
                  autoComplete: "email",
                  placeholder: "Enter your email address...",
                }}
              />
            )}
          />
          <form.SubmitButton size="xl">Continue with email</form.SubmitButton>
        </form.Form>
      </form.AppForm>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button variant="ghost" disabled={isSubmitting} onClick={onBack}>
            {backLabel}
          </Button>
        )}
      </form.Subscribe>
    </>
  );
}

const CheckVerificationOtpForm = Schema.Struct({
  otp: Schema.Trim.check(Schema.isBetweenLength(6, 6)),
});

const EmailOtpErrorCode = Schema.Literals(Struct.keys(EMAIL_OTP_ERROR_CODES));

const codeFailureMessages: Record<typeof EmailOtpErrorCode.Type, string> = {
  INVALID_OTP: "That code isn't right. Check the email and try again.",
  OTP_EXPIRED: "That code has expired. Go back to request a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Go back to request a new one.",
};

interface ConfirmEmailStepProps {
  email: EmailAddress;
  backLabel: string;
  onBack: () => void;
}

function ConfirmEmailStep({ email, backLabel, onBack }: ConfirmEmailStepProps) {
  const resumeNavigation = useResumeNavigationOptions();

  const form = useUserForm({
    schema: CheckVerificationOtpForm,
    defaultValues: {
      otp: "",
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      const authClient = yield* AuthClient;

      const exit = yield* Effect.exit(
        authClient.use(
          async (client) =>
            await client.signIn.emailOtp({
              otp: value.otp,
              email,
            })
        )
      );

      if (Exit.isSuccess(exit)) {
        // Better Auth's redirectPlugin already navigated when the sign-in resumes an OAuth authorization.
        if (
          !Schema.is(
            Schema.Struct({
              redirect: Schema.Literal(true),
              url: Schema.NonEmptyString,
            })
          )(exit.value.data)
        ) {
          yield* navigateTo(resumeNavigation);
        }

        return;
      }

      const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause));

      const code = Schema.is(AuthClientError)(error) ? error.code : undefined;

      yield* showExitToast(exit, {
        failure: "Couldn't verify the code",
        errorMessages: {
          AuthClientError: Schema.is(EmailOtpErrorCode)(code)
            ? codeFailureMessages[code]
            : sharedFailureMessage(exit.cause),
        },
      });
    }),
  });

  return (
    <>
      <h1 {...stylex.props(styles.title)}>Check your email</h1>
      <p {...stylex.props(styles.prompt)}>We sent a login code to {email}.</p>
      <form.AppForm>
        <form.Form {...stylex.props(styles.form)}>
          <form.AppField
            name="otp"
            children={(field) => (
              <field.Input
                label={{
                  children: "Enter code",
                  xstyle: a11yStyles.visuallyHidden,
                }}
                input={{
                  size: "xl",
                  type: "text",
                  autoComplete: "one-time-code",
                  placeholder: "Enter code...",
                  xstyle: styles.otp,
                }}
              />
            )}
          />
          <form.SubmitButton size="xl">
            Continue with login code
          </form.SubmitButton>
        </form.Form>
      </form.AppForm>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button variant="ghost" disabled={isSubmitting} onClick={onBack}>
            {backLabel}
          </Button>
        )}
      </form.Subscribe>
    </>
  );
}

interface EmailCodeFlowProps {
  readonly intent: EmailCodeIntent;
}

type EmailCodeStep =
  | { readonly kind: "choose-method" }
  | { readonly kind: "enter-email" }
  | { readonly kind: "confirm-email"; readonly email: EmailAddress };

export function EmailCodeFlow({ intent }: EmailCodeFlowProps) {
  const [state, setState] = useState<EmailCodeStep>({
    kind: "choose-method",
  });

  const backLabel = intent === "login" ? "Back to login" : "Back to signup";

  function handleBack() {
    setState({ kind: "choose-method" });
  }

  function renderStep() {
    switch (state.kind) {
      case "choose-method": {
        return (
          <ChooseMethodStep
            intent={intent}
            onChooseEmail={() => {
              setState({ kind: "enter-email" });
            }}
          />
        );
      }

      case "enter-email": {
        return (
          <EnterEmailStep
            backLabel={backLabel}
            onEnterEmail={(email) => {
              setState({ kind: "confirm-email", email });
            }}
            onBack={handleBack}
          />
        );
      }

      case "confirm-email": {
        return (
          <ConfirmEmailStep
            email={state.email}
            backLabel={backLabel}
            onBack={handleBack}
          />
        );
      }

      default: {
        throw new Error("Unknown email code step");
      }
    }
  }

  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        key={state.kind}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{
          opacity: 1,
          scale: 1,
        }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={motionTransitions.standard}
        {...stylex.props(styles.root)}
      >
        {renderStep()}
      </motion.div>
    </AnimatePresence>
  );
}
