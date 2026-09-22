import { createFileRoute } from "@tanstack/react-router";

import { AppPage } from "#/components/app-page.tsx";

import { ThemeSelect } from "./-components/theme-select.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/settings/")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage
      title="Preferences"
      description="Choose how Recount looks on this device."
    >
      <ThemeSelect />
    </AppPage>
  );
}
