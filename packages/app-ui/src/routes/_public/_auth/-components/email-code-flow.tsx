import { User } from "@recount/domain/identity";
import type { EmailAddress } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { motionTransitions } from "@recount/ui/motion";
import { useToastManager } from "@recount/ui/toast";
import {
  $fontFamily,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { getRouteApi, Link } from "@tanstack/react-router";
import { EMAIL_OTP_ERROR_CODES } from "better-auth/client/plugins";
import { Cause, Effect, Exit, Option, Schema, Struct } from "effect";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { useAppForm } from "#components/app-form.tsx";
import { useAppHost } from "#host/app-host.tsx";
import { desktopDownloadUrl } from "#lib/desktop-download.ts";
import { sharedFailureMessage } from "#lib/failure-message.ts";
import { useResumeNavigation } from "#lib/return-navigation.ts";
import {
  BetterAuthClientError,
  BetterAuthClient,
} from "#runtime/better-auth-client.ts";
import { appRuntime } from "#runtime/runtime.ts";

const authRoute = getRouteApi("/_auth");

/**
 * Log in and sign up are one flow. Better Auth's email code sign-in creates the account
 * if it does not exist. The intent changes only the text and the link to the other flow.
 */
type EmailCodeIntent = "login" | "signup";

type EmailCodeStep =
  | { step: "choose-method" }
  | { step: "enter-email" }
  | { email: EmailAddress; step: "confirm-email" };

interface EmailCodeFlowProps {
  readonly intent: EmailCodeIntent;
}

export function EmailCodeFlow({ intent }: EmailCodeFlowProps) {
  const [state, setState] = useState<EmailCodeStep>({
    step: "choose-method",
  });

  const backLabel = intent === "login" ? "Back to login" : "Back to signup";

  function handleBack() {
    setState({ step: "choose-method" });
  }

  function renderStep() {
    switch (state.step) {
      case "choose-method": {
        return (
          <ChooseMethodStep
            intent={intent}
            onChooseEmail={() => {
              setState({ step: "enter-email" });
            }}
          />
        );
      }

      case "enter-email": {
        return (
          <EnterEmailStep
            backLabel={backLabel}
            onEnterEmail={(email) => {
              setState({ email, step: "confirm-email" });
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
        key={state.step}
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

interface ChooseMethodStepProps {
  intent: EmailCodeIntent;
  onChooseEmail: () => void;
}

function ChooseMethodStep({ intent, onChooseEmail }: ChooseMethodStepProps) {
  const search = authRoute.useSearch();
  const { recordedActivity } = useAppHost();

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
      {recordedActivity.kind === "unsupported" && (
        <p {...stylex.props(styles.prompt)}>
          <a href={desktopDownloadUrl}>Download Recount for Mac</a>
        </p>
      )}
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
  const toastManager = useToastManager();

  const defaultValues: typeof SendVerificationOtpForm.Encoded = {
    email: email ?? "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(SendVerificationOtpForm),
    },
    onSubmit: async ({ value }) => {
      const exit = await appRuntime.runPromiseExit(
        Effect.gen(function* () {
          const input = yield* Schema.decodeEffect(SendVerificationOtpForm)(
            value
          );

          const auth = yield* BetterAuthClient;

          yield* auth.use(
            async (client) =>
              await client.emailOtp.sendVerificationOtp({
                email: input.email,
                type: "sign-in",
              })
          );

          return input.email;
        })
      );

      Exit.match(exit, {
        onSuccess: onEnterEmail,
        onFailure: (cause) => {
          toastManager.add({
            type: "error",
            title: "Couldn't send a login code",
            description: sharedFailureMessage(cause),
          });
        },
      });
    },
  });

  return (
    <>
      <h1 {...stylex.props(styles.title)}>What&apos;s your email address?</h1>
      <Form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        {...stylex.props(styles.form)}
      >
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
        <form.AppForm>
          <form.SubmitButton size="xl">Continue with email</form.SubmitButton>
        </form.AppForm>
      </Form>
      <Button variant="ghost" onClick={onBack}>
        {backLabel}
      </Button>
    </>
  );
}

const CheckVerificationOtpForm = Schema.Struct({
  otp: Schema.String.check(Schema.isBetweenLength(6, 6)),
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
  const resumeNavigation = useResumeNavigation();
  const toastManager = useToastManager();

  const defaultValues: typeof CheckVerificationOtpForm.Encoded = {
    otp: "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(CheckVerificationOtpForm),
    },
    onSubmit: async ({ value }) => {
      const exit = await appRuntime.runPromiseExit(
        Effect.gen(function* () {
          const input = yield* Schema.decodeEffect(CheckVerificationOtpForm)(
            value
          );

          const auth = yield* BetterAuthClient;

          yield* auth.use(
            async (client) =>
              await client.signIn.emailOtp({
                otp: input.otp,
                email,
              })
          );
        })
      );

      await Exit.match(exit, {
        onSuccess: resumeNavigation,
        onFailure: (cause) => {
          const error = Option.getOrUndefined(Cause.findErrorOption(cause));

          const code =
            error instanceof BetterAuthClientError ? error.code : undefined;

          toastManager.add({
            type: "error",
            title: "Couldn't verify the code",
            description: Schema.is(EmailOtpErrorCode)(code)
              ? codeFailureMessages[code]
              : sharedFailureMessage(cause),
          });
        },
      });
    },
  });

  return (
    <>
      <h1 {...stylex.props(styles.title)}>Check your email</h1>
      <p {...stylex.props(styles.prompt)}>We sent a login code to {email}.</p>
      <Form
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        {...stylex.props(styles.form)}
      >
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
        <form.AppForm>
          <form.SubmitButton size="xl">
            Continue with login code
          </form.SubmitButton>
        </form.AppForm>
      </Form>
      <Button variant="ghost" onClick={onBack}>
        {backLabel}
      </Button>
    </>
  );
}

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
