import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $color, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { env } from "../env.ts";

export function Header() {
  return (
    <header {...stylex.props(styles.header)}>
      <a href="/" {...stylex.props(styles.brand)}>
        <Icons.Logo size={20} />
        Recount
      </a>
      <div {...stylex.props(styles.actions)}>
        <Button
          variant="ghost"
          nativeButton={false}
          render={<a href={env.VITE_WEB_APP_URL}>Sign in</a>}
        />
        <Button
          nativeButton={false}
          render={
            <a href={new URL("/signup", env.VITE_WEB_APP_URL).href}>Sign up</a>
          }
        />
      </div>
    </header>
  );
}

const styles = stylex.create({
  header: {
    alignItems: "center",
    backgroundColor: $color.background,
    display: "flex",
    insetBlockStart: 0,
    justifyContent: "space-between",
    position: "sticky",
    // Above the hero buttons, which are positioned.
    zIndex: 1,
    height: "64px",
  },
  brand: {
    gap: $spacing[2],
    textDecoration: "none",
    alignItems: "center",
    color: $color.foreground,
    display: "inline-flex",
    fontWeight: $fontWeight.semibold,
  },
  actions: {
    gap: $spacing[2],
    display: "flex",
  },
});
