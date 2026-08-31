import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";

import { Sidebar } from "./-components/sidebar.tsx";

export const Route = createFileRoute("/_app/$workspaceSlug")({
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
    <div>
      <Sidebar workspaceId={workspace.id} />
      <Outlet />
    </div>
  );
}
