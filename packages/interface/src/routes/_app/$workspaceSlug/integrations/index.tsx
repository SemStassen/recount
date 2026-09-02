import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/$workspaceSlug/integrations/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <div>Hello Integrations!</div>;
}
