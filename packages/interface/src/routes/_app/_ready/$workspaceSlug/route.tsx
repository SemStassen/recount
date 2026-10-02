import { colorVars, radiusVars, spacingVars } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";

import { WorkspaceProvider } from "#atoms/workspace-scope.tsx";
import { CreateActivityDialog } from "#features/activity/create-activity-dialog.tsx";
import { DeleteActivityDialog } from "#features/activity/delete-activity-dialog.tsx";
import { CreateClientDialog } from "#features/client/create-client-dialog.tsx";
import { DeleteClientDialog } from "#features/client/delete-client-dialog.tsx";
import { DeleteIntegrationDialog } from "#features/integration/delete-integration-dialog.tsx";
import { CreateProjectDialog } from "#features/project/create-project-dialog.tsx";
import { DeleteProjectDialog } from "#features/project/delete-project-dialog.tsx";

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
    <WorkspaceProvider key={workspace.id} workspaceId={workspace.id}>
      <div {...stylex.props(styles.root)}>
        <Sidebar />
        <main {...stylex.props(styles.main)}>
          <Outlet />
        </main>
      </div>
      <CreateProjectDialog />
      <DeleteProjectDialog />
      <CreateActivityDialog />
      <DeleteActivityDialog />
      <CreateClientDialog />
      <DeleteClientDialog />
      <DeleteIntegrationDialog />
    </WorkspaceProvider>
  );
}

const styles = stylex.create({
  root: {
    flex: 1,
    display: "flex",
    flexDirection: "row",
    minHeight: 0,
  },
  main: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: "0.5px",
    flex: 1,
    display: "flex",
    flexDirection: "column",
    marginBottom: spacingVars[2],
    marginRight: spacingVars[2],
    marginTop: spacingVars[2],
  },
});
