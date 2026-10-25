import { useAtom } from "@effect/atom-react";
import {
  $breakpoint,
  $controlHeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { sidebarOpenAtom } from "#atoms/settings.ts";
import { $appPage } from "#components/app-page.stylex.ts";
import { AppShell, AppShellMain } from "#components/app-shell/app-shell.tsx";
import { CollapsibleSidebar } from "#components/app-shell/sidebar.tsx";

import { AppSidebar } from "./-components/app-sidebar.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const [isSidebarOpen, setIsSidebarOpen] = useAtom(sidebarOpenAtom);

  return (
    <AppShell
      xstyle={
        isSidebarOpen
          ? styles.reserveSidebarToggleSpaceOnMobile
          : styles.reserveSidebarToggleSpace
      }
    >
      <CollapsibleSidebar
        isOpen={isSidebarOpen}
        onOpenChange={setIsSidebarOpen}
      >
        <AppSidebar />
      </CollapsibleSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}

// Unless the sidebar sits beside the page, the pinned toggle sits over the page header.
const styles = stylex.create({
  reserveSidebarToggleSpace: {
    [$appPage.headerInsetStart]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
  reserveSidebarToggleSpaceOnMobile: {
    [$appPage.headerInsetStart]: {
      default: "0px",
      [$breakpoint.mobile]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
    },
  },
});
