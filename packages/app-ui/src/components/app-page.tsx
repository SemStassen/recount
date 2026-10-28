import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $color,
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

/** Goes up one level in the route tree, so it also works when the page was opened from a link. */
export function AppPageBackLink({ children }: AppPageProps) {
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

export function AppPageHeader({ children }: AppPageProps) {
  return <header {...stylex.props(styles.header)}>{children}</header>;
}

export function AppPageHeaderStart({ children }: AppPageProps) {
  return <div {...stylex.props(styles.headerStart)}>{children}</div>;
}

export function AppPageHeaderEnd({ children }: AppPageProps) {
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
  backLink: {
    insetBlockStart: $spacing[4],
    insetInlineStart: $spacing[4],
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
