import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $controlHeight,
  $duration,
  $easing,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { $appPage, $appPageHeader } from "./app-page.stylex.ts";

interface AppPageProps {
  children: React.ReactNode;
}

export function AppPage({ children }: AppPageProps) {
  return <section {...stylex.props(styles.root)}>{children}</section>;
}

interface AppPageBackLinkProps {
  children: React.ReactNode;
}

/** Goes up one level in the route tree, so it also works when a link opened the page. */
export function AppPageBackLink({ children }: AppPageBackLinkProps) {
  return (
    <Button
      nativeButton={false}
      variant="ghost"
      xstyle={styles.backLink}
      render={
        <Link to="..">
          <Icons.ChevronLeft />
          {children}
        </Link>
      }
    />
  );
}

interface AppPageHeaderProps {
  children: React.ReactNode;
}

export function AppPageHeader({ children }: AppPageHeaderProps) {
  return <header {...stylex.props(styles.header)}>{children}</header>;
}

interface AppPageHeaderStartProps {
  children: React.ReactNode;
}

export function AppPageHeaderStart({ children }: AppPageHeaderStartProps) {
  return <div {...stylex.props(styles.headerStart)}>{children}</div>;
}

interface AppPageHeaderEndProps {
  children: React.ReactNode;
}

export function AppPageHeaderEnd({ children }: AppPageHeaderEndProps) {
  return <div {...stylex.props(styles.headerEnd)}>{children}</div>;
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
    position: "relative",
    minHeight: 0,
  },
  // Sits where the page header's content starts, so it clears a pinned sidebar toggle.
  backLink: {
    insetBlockStart: `calc((${$appPageHeader.height} - ${$controlHeight.md}) / 2)`,
    insetInlineStart: `calc(${$appPageHeader.paddingInline} + ${$appPage.headerInsetStart})`,
    position: "absolute",
  },
  header: {
    gap: $spacing[3],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    paddingInlineEnd: $appPageHeader.paddingInline,
    paddingInlineStart: `calc(${$appPageHeader.paddingInline} + ${$appPage.headerInsetStart})`,
    transitionDuration: $duration.normal,
    transitionProperty: "padding-inline-start",
    transitionTimingFunction: $easing.standard,
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    minHeight: $appPageHeader.height,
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
  content: {
    marginInline: "auto",
    paddingInline: $spacing[4],
    overflowY: "scroll",
    paddingTop: $spacing[10],
    width: "100%",
  },
  narrow: {
    maxWidth: "44rem",
  },
  wide: {
    maxWidth: "72rem",
  },
});
