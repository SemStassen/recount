import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/$workspaceSlug/demo/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <div>Hello &quot;/_app/$workspaceSlug/demo/&quot;!</div>;
}
