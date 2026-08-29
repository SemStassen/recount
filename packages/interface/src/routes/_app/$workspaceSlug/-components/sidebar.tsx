import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { Timer } from "./timer.tsx";

export function Sidebar() {
  return (
    <aside {...stylex.props(styles.root)}>
      <Timer />
    </aside>
  );
}

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: spacingVars[3],
    padding: spacingVars[2],
  },
});
