import { Spinner } from "@recount/ui/spinner";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

const styles = stylex.create({
  label: {
    gap: "inherit",
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
  },
  hiddenLabel: {
    opacity: 0,
  },
  spinner: {
    inset: 0,
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
  },
});

interface PendingLabelProps {
  readonly isPending: boolean;
  readonly children: ReactNode;
}

/** A button label that keeps the button's width while a spinner replaces it. */
export function PendingLabel({ isPending, children }: PendingLabelProps) {
  return (
    <>
      <span {...stylex.props(styles.label, isPending && styles.hiddenLabel)}>
        {children}
      </span>
      {isPending && (
        <span {...stylex.props(styles.spinner)}>
          <Spinner size="sm" />
        </span>
      )}
    </>
  );
}
