import { useAtom } from "@effect/atom-react";
import { $controlHeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useState } from "react";

import { sidebarOpenAtom } from "#atoms/settings.ts";
import { $appPage } from "#components/app-page.stylex.ts";
import { AppShell, AppShellMain } from "#components/app-shell/app-shell.tsx";
import { CollapsibleSidebar } from "#components/app-shell/sidebar.tsx";
import { useIsMobile } from "#hooks/use-media-query.ts";

import { AppSidebar } from "./-components/app-sidebar.tsx";
import { SidebarToggle } from "./-components/sidebar-toggle.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app"
)({
  component: RouteComponent,
});

function RouteComponent() {
  const isMobile = useIsMobile();
  const [isSidebarOpen, setIsSidebarOpen] = useAtom(sidebarOpenAtom);
  // The mobile sheet covers the page, so it starts closed and isn't remembered.
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const isOpen = isMobile ? isSheetOpen : isSidebarOpen;
  const setIsOpen = isMobile ? setIsSheetOpen : setIsSidebarOpen;

  return (
    <AppShell
      xstyle={(isMobile || !isOpen) && styles.reserveSidebarToggleSpace}
    >
      <CollapsibleSidebar
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isSheet={isMobile}
        toggle={<SidebarToggle isOpen={isOpen} onOpenChange={setIsOpen} />}
      >
        <AppSidebar />
      </CollapsibleSidebar>
      <AppShellMain>
        <Outlet />
      </AppShellMain>
    </AppShell>
  );
}

const styles = stylex.create({
  // Unless the sidebar sits beside the page, the pinned toggle sits over the page header.
  reserveSidebarToggleSpace: {
    [$appPage.headerInsetStart]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
});
