import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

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
  return <div {...stylex.props(styles.headerStart)}>{children}</div>;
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
  size: "container" | "full";
}

export function AppPageContent({ children, size }: AppPageContentProps) {
  return (
    <div
      {...stylex.props(
        styles.content,
        size === "container" && styles.container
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
    borderColor: $color.border,
    borderStyle: "solid",
    borderWidth: 0,
    gap: $spacing[3],
    paddingInline: $spacing[3],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    minHeight: $spacing[12],
  },
  headerStart: {
    flex: 1,
    gap: $spacing[3],
    alignItems: "center",
    display: "flex",
    minWidth: 0,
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
    paddingInline: $spacing[4],
    paddingTop: $spacing[4],
  },
  container: {
    marginInline: "auto",
    maxWidth: "72rem",
    overflowY: "scroll",
    width: "100%",
  },
});
