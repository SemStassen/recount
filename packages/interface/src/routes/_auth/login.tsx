import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Input } from "@recount/ui/input";
import { fontSizeVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";

export const Route = createFileRoute("/_auth/login")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        key="chooseMethod"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{
          opacity: 1,
          scale: 1,
        }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ type: "spring", duration: 0.25 }}
      >
        <h1>Log in to Recount</h1>
        <Button size="xl">Continue with email</Button>
        <Form>
          <Input size="xl" placeholder="This is a placeholder..." />
        </Form>
        <p {...stylex.props(styles.eyebrow)}>
          Don't have an account? <Link to="/signup">Sign up</Link>
        </p>
      </motion.div>
    </AnimatePresence>
  );
}

const styles = stylex.create({
  eyebrow: {
    fontSize: fontSizeVars.sm,
  },
});
