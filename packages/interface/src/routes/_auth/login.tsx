import { Button } from "@recount/ui/button";
import { fontSizeVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

export const Route = createFileRoute("/_auth/login")({
  component: RouteComponent,
});

type Steps = "chooseMethod";

function RouteComponent() {
  const [step, setStep] = useState<Steps>("chooseMethod");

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
      >
        {
          {
            chooseMethod: (
              <>
                <h1>Log in to Recount</h1>
                <Button size="xl">Continue with email</Button>
                <p {...stylex.props(styles.eyebrow)}>
                  Don't have an account? <Link to="/signup">Sign up</Link>
                </p>
              </>
            ),
          }[step]
        }
      </motion.div>
    </AnimatePresence>
  );
}

const styles = stylex.create({
  eyebrow: {
    fontSize: fontSizeVars.sm,
  },
});
