import { colorVars, radiusVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";

import { DeleteIntegrationDialog } from "#/features/integration/delete-integration-dialog.tsx";
import { CreateProjectDialog } from "#/features/project/create-project-dialog.tsx";
import { DeleteProjectDialog } from "#/features/project/delete-project-dialog.tsx";

import { Sidebar } from "./-components/sidebar.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug")({
  beforeLoad: ({ context: { workspaces }, params }) => {
    const activeWorkspace = workspaces.find(
      (workspace) => workspace.slug === params.workspaceSlug
    );

    if (!activeWorkspace) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return {
      workspace: activeWorkspace,
    };
  },

  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();

  return (
    <>
      <div {...stylex.props(styles.root)}>
        <Sidebar workspaceId={workspace.id} />
        <main {...stylex.props(styles.main)}>
          <Outlet />
        </main>
      </div>
      <CreateProjectDialog workspaceId={workspace.id} />
      <DeleteProjectDialog workspaceId={workspace.id} />
      <DeleteIntegrationDialog workspaceId={workspace.id} />
    </>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "flex",
    flexDirection: "row",
  },
  main: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: "0.5px",
    flex: 1,
    marginBottom: spacingVars[2],
    marginRight: spacingVars[2],
    marginTop: spacingVars[2],
  },
});
