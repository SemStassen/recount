import { createFileRoute } from "@tanstack/react-router";

import { AppPage } from "#/components/app-page.tsx";

export const Route = createFileRoute(
  "/_app/_ready/$workspaceSlug/projects/$projectId/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage title="Projects">
      <div />
    </AppPage>
  );
}
