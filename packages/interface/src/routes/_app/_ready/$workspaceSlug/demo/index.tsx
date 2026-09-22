import { createFileRoute } from "@tanstack/react-router";

import { AppPage } from "#/components/app-page.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/demo/")({
  component: RouteComponent,
});

function RouteComponent() {
  return <AppPage title="Demo">Demo content goes here.</AppPage>;
}
