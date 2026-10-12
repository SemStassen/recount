import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/"
)({
  beforeLoad: ({ context: { auth, workspaces } }) => {
    const lastActiveWorkspace = workspaces.find(
      (workspace) => workspace.id === auth.session.lastActiveWorkspaceId
    );

    /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
    throw redirect({
      to: "/$workspaceSlug",
      params: {
        workspaceSlug: lastActiveWorkspace?.slug ?? workspaces[0].slug,
      },
    });
  },
});
