import { Icons } from "@recount/ui/icons";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_auth")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.content)}>
        <Icons.Logo size={40} />
        <Outlet />
      </div>
    </div>
  );
}

const styles = stylex.create({
  root: {
    height: "100%",
    paddingBlock: spacingVars[12],
    display: "flex",
    justifyContent: "center",
  },
  content: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: spacingVars[6],
    marginTop: "max(0px, 50svh - 240px)",
  },
});
