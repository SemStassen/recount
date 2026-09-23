import { createFileRoute } from "@tanstack/react-router";

import {
  AppPageBreadcrumbs,
  AppPage,
  AppPageContent,
  AppPageHeader,
} from "#/components/app-page.tsx";

export const Route = createFileRoute("/_app/_ready/$workspaceSlug/demo/")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage>
      <AppPageHeader>
        <AppPageBreadcrumbs>
          <span aria-current="page">Demo</span>
        </AppPageBreadcrumbs>
      </AppPageHeader>
      <AppPageContent size="full">Demo content goes here.</AppPageContent>
    </AppPage>
  );
}
