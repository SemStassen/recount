import { useAtomValue } from "@effect/atom-react";
import {
  $color,
  $controlHeight,
  $fontSize,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { $appShell } from "./app-shell/app-shell.stylex.ts";
import { sidebarOpenAtom } from "./app-shell/sidebar-state.ts";

interface AppPageProps {
  children: React.ReactNode;
}

export function AppPage({ children }: AppPageProps) {
  return <section {...stylex.props(styles.root)}>{children}</section>;
}

export function AppPageHeader({ children }: AppPageProps) {
  return <header {...stylex.props(styles.header)}>{children}</header>;
}

export function AppPageHeaderStart({ children }: AppPageProps) {
  const isSidebarOpen = useAtomValue(sidebarOpenAtom);

  return (
    <div {...stylex.props(styles.headerStart)}>
      {!isSidebarOpen && <div {...stylex.props(styles.sidebarToggleSpace)} />}
      {children}
    </div>
  );
}

export function AppPageHeaderEnd({ children }: AppPageProps) {
  return <div {...stylex.props(styles.headerEnd)}>{children}</div>;
}

export function AppPageBreadcrumbs({ children }: AppPageProps) {
  return (
    <nav aria-label="Breadcrumbs" {...stylex.props(styles.breadcrumbs)}>
      {children}
    </nav>
  );
}

interface AppPageContentProps {
  children: React.ReactNode;
  width: "narrow" | "wide" | "full";
}

export function AppPageContent({ children, width }: AppPageContentProps) {
  return (
    <div
      {...stylex.props(
        styles.content,
        width === "narrow" && styles.narrow,
        width === "wide" && styles.wide
      )}
    >
      {children}
    </div>
  );
}

const styles = stylex.create({
  root: {
    flex: "auto",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
  },
  header: {
    gap: $spacing[3],
    paddingInline: $appShell.headerPaddingInline,
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    minHeight: $appShell.headerHeight,
  },
  headerStart: {
    flex: 1,
    gap: $spacing[3],
    alignItems: "center",
    display: "flex",
    minWidth: 0,
  },
  // Leaves room for the sidebar toggle, which stays pinned over this spot.
  sidebarToggleSpace: {
    flexShrink: 0,
    width: $controlHeight.sm,
  },
  headerEnd: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
  breadcrumbs: {
    gap: $spacing[2],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    fontSize: $fontSize.sm,
    minWidth: 0,
  },
  content: {
    marginInline: "auto",
    paddingInline: $spacing[4],
    overflowY: "scroll",
    paddingTop: $spacing[4],
    width: "100%",
  },
  narrow: {
    maxWidth: "44rem",
  },
  wide: {
    maxWidth: "72rem",
  },
});
