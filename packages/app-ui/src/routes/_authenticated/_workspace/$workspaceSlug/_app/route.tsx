import { useAtomValue } from "@effect/atom-react";
import { $controlHeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { sidebarOpenAtom } from "#atoms/settings.ts";
import { $appPage } from "#components/app-page.stylex.ts";
import { AppShell } from "#components/app-shell/app-shell.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";
import { SidebarToggle } from "./-components/sidebar-toggle.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const isSidebarOpen = useAtomValue(sidebarOpenAtom);

  return (
    <AppShell
      sidebar={<AppSidebar />}
      isSidebarOpen={isSidebarOpen}
      sidebarToggle={<SidebarToggle />}
      xstyle={!isSidebarOpen && styles.reserveSidebarToggleSpace}
    >
      <Outlet />
    </AppShell>
  );
}

const styles = stylex.create({
  // With the sidebar closed, the pinned toggle sits over the page header.
  reserveSidebarToggleSpace: {
    [$appPage.headerInsetStart]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
});
