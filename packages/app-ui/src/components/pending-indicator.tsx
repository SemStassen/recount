import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import { $duration } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const appear = stylex.keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

const styles = stylex.create({
  root: {
    animationDelay: $duration.normal,
    animationDuration: $duration.fast,
    animationFillMode: "both",
    animationName: appear,
    display: "inline-flex",
  },
});

/** A loading spinner that appears only when loading takes long enough to notice. */
export function PendingIndicator() {
  return (
    <span {...stylex.props(styles.root)}>
      <Spinner />
      <span {...stylex.props(a11yStyles.visuallyHidden)}>Loading</span>
    </span>
  );
}
