import type { WorkspaceId } from "@recount/kernel";
import { spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { Timer } from "./timer.tsx";

export function Sidebar({ workspaceId }: { workspaceId: WorkspaceId }) {
  return (
    <aside {...stylex.props(styles.root)}>
      <ul {...stylex.props(styles.navigation)}>
        <li>
          <Link from="/$workspaceSlug" to="/$workspaceSlug">
            Time entries
          </Link>
        </li>
        <li>
          <Link from="/$workspaceSlug" to="/$workspaceSlug/projects">
            Projects
          </Link>
        </li>
        <li>
          <Link from="/$workspaceSlug" to="/$workspaceSlug/integrations">
            integrations
          </Link>
        </li>
      </ul>
      <Timer workspaceId={workspaceId} />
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
  navigation: {
    display: "flex",
    flexDirection: "column",
  },
});
