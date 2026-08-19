import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/$workspaceSlug")({
  component: RouteComponent,
});

function RouteComponent() {
  return <Outlet />;
}
