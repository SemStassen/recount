import { Spinner } from "@recount/ui/spinner";
import { $duration } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const appear = stylex.keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

const disappear = stylex.keyframes({
  from: { opacity: 1 },
  to: { opacity: 0 },
});

const styles = stylex.create({
  root: {
    gap: "inherit",
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
    position: "relative",
  },
  label: {
    gap: "inherit",
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
  },
  labelPending: {
    animationDelay: $duration.normal,
    animationDuration: $duration.fast,
    animationFillMode: "both",
    animationName: disappear,
  },
  spinner: {
    inset: 0,
    alignItems: "center",
    animationDelay: $duration.normal,
    animationDuration: $duration.fast,
    animationFillMode: "both",
    animationName: appear,
    display: "flex",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
  },
});

interface PendingLabelProps {
  isPending: boolean;
  children: React.ReactNode;
}

export function PendingLabel({ isPending, children }: PendingLabelProps) {
  return (
    <span {...stylex.props(styles.root)}>
      <span {...stylex.props(styles.label, isPending && styles.labelPending)}>
        {children}
      </span>
      {isPending ? (
        <span {...stylex.props(styles.spinner)}>
          <Spinner size="sm" />
        </span>
      ) : null}
    </span>
  );
}
