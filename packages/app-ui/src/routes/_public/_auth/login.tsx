import { User } from "@recount/domain/identity";
import type { EmailAddress } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { motionTransitions } from "@recount/ui/motion";
import {
  $fontFamily,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Effect, Schema } from "effect";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { useAppForm } from "#components/app-form.tsx";
import { useAppHost } from "#host/app-host.tsx";
import { desktopDownloadUrl } from "#lib/desktop-download.ts";
import { useResumeNavigation } from "#lib/return-navigation.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute("/_auth/login")({
  component: RouteComponent,
});

type LoginFlow =
  | { step: "choose-method" }
  | { step: "enter-email" }
  | { email: EmailAddress; step: "confirm-email" };

function RouteComponent() {
  const [state, setState] = useState<LoginFlow>({ step: "choose-method" });

  function handleChooseEmail() {
    setState({ step: "enter-email" });
  }

  function handleEnterEmail(email: EmailAddress) {
    setState({ email, step: "confirm-email" });
  }

  function handleBack() {
    setState({ step: "choose-method" });
  }

  function renderStep() {
    switch (state.step) {
      case "choose-method": {
        return <ChooseLoginMethodStep onChooseEmail={handleChooseEmail} />;
      }

      case "enter-email": {
        return (
          <EnterEmailStep onEnterEmail={handleEnterEmail} onBack={handleBack} />
        );
      }

      case "confirm-email": {
        return <ConfirmEmailStep email={state.email} onBack={handleBack} />;
      }

      default: {
        throw new Error("Unknown login step");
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

interface ChooseLoginMethodStepProps {
  onChooseEmail: () => void;
}

function ChooseLoginMethodStep({ onChooseEmail }: ChooseLoginMethodStepProps) {
  const search = Route.useSearch();
  const { recordedActivity } = useAppHost();

  return (
    <>
      <h1 {...stylex.props(styles.title)}>Log in to Recount</h1>
      <Button size="xl" onClick={onChooseEmail}>
        Continue with email
      </Button>
      <p {...stylex.props(styles.prompt)}>
        Don&apos;t have an account?{" "}
        <Link to="/signup" search={search}>
          Sign up
        </Link>
      </p>
      {recordedActivity.kind === "unsupported" && (
        <p {...stylex.props(styles.prompt)}>
          <a href={desktopDownloadUrl}>Download Recount for Mac</a>
        </p>
      )}
    </>
  );
}

const sendVerificationOtpSchema = Schema.Struct({
  email: User.fields.email,
});

interface EnterEmailStepProps {
  onEnterEmail: (submittedEmail: EmailAddress) => void;
  onBack: () => void;
}

function EnterEmailStep({ onEnterEmail, onBack }: EnterEmailStepProps) {
  const { email } = Route.useSearch();

  const defaultValues: typeof sendVerificationOtpSchema.Encoded = {
    email: email ?? "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(sendVerificationOtpSchema),
    },
    onSubmit: async ({ value }) => {
      await appRuntime.runPromise(
        Effect.gen(function* () {
          const input = yield* Schema.decodeEffect(sendVerificationOtpSchema)(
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

          onEnterEmail(input.email);
        })
      );
    },
  });

  return (
    <>
      <h1 {...stylex.props(styles.title)}>What&apos;s your email address?</h1>
      <form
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
                placeholder: "Enter your email address...",
              }}
            />
          )}
        />
        <Button size="xl" type="submit">
          Continue with email
        </Button>
      </form>
      <Button variant="ghost" onClick={onBack}>
        Back to login
      </Button>
    </>
  );
}

const checkVerificationOtpSchema = Schema.Struct({
  otp: Schema.String.check(Schema.isBetweenLength(6, 6)),
});

interface ConfirmEmailStepProps {
  email: EmailAddress;
  onBack: () => void;
}

function ConfirmEmailStep({ email, onBack }: ConfirmEmailStepProps) {
  const resumeNavigation = useResumeNavigation();

  const defaultValues: typeof checkVerificationOtpSchema.Encoded = {
    otp: "",
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(checkVerificationOtpSchema),
    },
    onSubmit: async ({ value }) => {
      await appRuntime.runPromise(
        Effect.gen(function* () {
          const input = yield* Schema.decodeEffect(checkVerificationOtpSchema)(
            value
          );

          const auth = yield* BetterAuthClient;

          const result = yield* auth.use(
            async (client) =>
              await client.signIn.emailOtp({
                otp: input.otp,
                email,
              })
          );

          // We interpret result.data existing as a successful sign-in
          if (result.data) {
            void resumeNavigation();
          }
        })
      );
    },
  });

  return (
    <>
      <h1 {...stylex.props(styles.title)}>Check your email</h1>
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
                placeholder: "Enter code...",
                xstyle: styles.otp,
              }}
            />
          )}
        />
        <Button size="xl" type="submit">
          Continue with login code
        </Button>
      </Form>
      <Button variant="ghost" onClick={onBack}>
        Back to login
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
