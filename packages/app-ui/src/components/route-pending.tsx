import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import * as stylex from "@stylexjs/stylex";

export function RoutePending() {
  return (
    <div aria-busy="true" {...stylex.props(styles.root)}>
      <Spinner />
      <span {...stylex.props(a11yStyles.visuallyHidden)}>Loading</span>
    </div>
  );
}

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
    flexGrow: 1,
    justifyContent: "center",
    height: "100%",
    width: "100%",
  },
});
