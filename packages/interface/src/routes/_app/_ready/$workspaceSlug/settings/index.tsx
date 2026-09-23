import { createFileRoute } from "@tanstack/react-router";

import {
  AppPageBreadcrumbs,
  AppPage,
  AppPageContent,
  AppPageHeader,
} from "#/components/app-page.tsx";

import { ThemeSelect } from "./-components/theme-select.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/settings/")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage>
      <AppPageHeader>
        <AppPageBreadcrumbs>
          <span aria-current="page">Preferences</span>
        </AppPageBreadcrumbs>
      </AppPageHeader>
      <AppPageContent size="container">
        <p>Choose how Recount looks on this device.</p>
        <ThemeSelect />
      </AppPageContent>
    </AppPage>
  );
}
