import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  fontFamilyVars,
  fontSizeVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

export function Timer() {
  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.duration)}>0:00:00</div>
      <Button size="xl">
        <Icons.Play />
      </Button>
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: spacingVars[3],
  },
  duration: {
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.lg,
  },
});
