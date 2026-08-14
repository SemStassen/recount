import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Input } from "@recount/ui/input";
import { a11yStyles } from "@recount/ui/styles.stylex";
import {
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Effect } from "effect";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { BetterAuthClient } from "#/lib/services/better-auth.ts";
import { runtime } from "#/lib/services/runtime.ts";

import { useAppForm } from "../../forms/app-form.tsx";

export const Route = createFileRoute("/_auth/login")({
  component: RouteComponent,
});

type LoginStep = "choose-method" | "enter-email" | "confirm-email";

function RouteComponent() {
  const [step, setStep] = useState<LoginStep>("choose-method");

  function handleChooseEmail() {
    setStep("enter-email");
  }

  function handleEnterEmail() {
    setStep("confirm-email");
  }

  function handleBack() {
    setStep("choose-method");
  }

  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        key={step}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{
          opacity: 1,
          scale: 1,
        }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ type: "spring", duration: 0.25 }}
        {...stylex.props(styles.root)}
      >
        {
          {
            "choose-method": (
              <ChooseLoginMethodStep onChooseEmail={handleChooseEmail} />
            ),
            "enter-email": (
              <EnterEmailStep
                onEnterEmail={handleEnterEmail}
                onBack={handleBack}
              />
            ),
            "confirm-email": <ConfirmEmailStep onBack={handleBack} />,
          }[step]
        }
      </motion.div>
    </AnimatePresence>
  );
}

interface ChooseLoginMethodStepProps {
  onChooseEmail: () => void;
}

function ChooseLoginMethodStep({ onChooseEmail }: ChooseLoginMethodStepProps) {
  return (
    <>
      <h1 {...stylex.props(styles.title)}>Log in to Recount</h1>
      <Button size="xl" onClick={onChooseEmail}>
        Continue with email
      </Button>
      <p {...stylex.props(styles.eyebrow)}>
        Don&apos;t have an account? <Link to="/signup">Sign up</Link>
      </p>
    </>
  );
}

interface EnterEmailStepProps {
  onEnterEmail: () => void;
  onBack: () => void;
}

function EnterEmailStep({ onEnterEmail, onBack }: EnterEmailStepProps) {
  const form = useAppForm({
    defaultValues: {
      email: "",
    },
    onSubmit: async ({ value }) => {
      await runtime.runPromise(
        Effect.gen(function* () {
          const auth = yield* BetterAuthClient;

          const result = yield* auth.use(
            async (client) =>
              await client.emailOtp.sendVerificationOtp({
                email: value.email,
                type: "sign-in",
              })
          );

          onEnterEmail();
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
        <form.AppField name="email">
          {(field) => (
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
        </form.AppField>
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

interface ConfirmEmailStepProps {
  onBack: () => void;
}

function ConfirmEmailStep({ onBack }: ConfirmEmailStepProps) {
  return (
    <>
      <h1 {...stylex.props(styles.title)}>Check your email</h1>
      <Form>
        <Input size="xl" placeholder="Enter your email address..." />
      </Form>
      <Button size="xl">Continue with login code</Button>
      <Button variant="ghost" onClick={onBack}>
        Back to login
      </Button>
    </>
  );
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: spacingVars[3],
  },
  title: {
    fontSize: fontSizeVars.lg,
    fontWeight: fontWeightVars.medium,
    textAlign: "center",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: spacingVars[3],
  },
  eyebrow: {
    fontSize: fontSizeVars.sm,
  },
});
