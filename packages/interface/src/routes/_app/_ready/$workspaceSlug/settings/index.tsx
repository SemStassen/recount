import { Card, CardContent } from "@recount/ui/card";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";

import { ThemeSelect } from "./-components/theme-select.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/settings/")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <div {...stylex.props(styles.root)}>
      <h1>Preferences</h1>
      <ThemeSelect />
    </div>
  );
}

const styles = stylex.create({
  root: {
    marginInline: spacingVars[10],
    marginTop: spacingVars[16],
  },
});
