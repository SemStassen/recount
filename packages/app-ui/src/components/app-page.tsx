import { useRender } from "@base-ui/react/use-render";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { focusStyles } from "@recount/ui/mixins.stylex";
import {
  $color,
  $duration,
  $easing,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { $appPage, $appPageHeader } from "./app-page.stylex.ts";

const styles = stylex.create({
  root: {
    flex: "auto",
    display: "flex",
    flexDirection: "column",
    position: "relative",
    minHeight: 0,
  },
  // A header without its border, so the link clears a pinned sidebar toggle like header content.
  backLinkBar: {
    insetBlockStart: 0,
    insetInlineStart: 0,
    position: "absolute",
    borderBottomWidth: 0,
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
    flex: "1",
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
  body: {
    flex: "1",
    overflow: "hidden",
    display: "flex",
    minHeight: 0,
  },
  toolbar: {
    gap: $spacing[2],
    paddingBlock: $spacing[2],
    paddingInline: $appPageHeader.paddingInline,
    alignItems: "center",
    display: "flex",
    justifyContent: "flex-end",
  },
  scrollContainer: {
    flex: "1",
    minHeight: 0,
    minWidth: 0,
    overflowY: "scroll",
    paddingBottom: $spacing[12],
  },
  content: {
    marginInline: "auto",
    paddingInline: $spacing[4],
    minWidth: 0,
    width: "100%",
  },
  contentNarrow: {
    maxWidth: "44rem",
  },
  contentWide: {
    maxWidth: "72rem",
  },
  tabs: {
    gap: $spacing[5],
    display: "flex",
    paddingInlineEnd: $appPageHeader.paddingInline,
    paddingInlineStart: `calc(${$appPageHeader.paddingInline} + ${$appPage.headerInsetStart})`,
    transitionDuration: $duration.normal,
    transitionProperty: "padding-inline-start",
    transitionTimingFunction: $easing.standard,
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    overflowX: "auto",
  },
  tab: {
    paddingBlock: $spacing[2.5],
    textDecoration: "none",
    alignItems: "center",
    color: {
      "[data-status='active']": $color.foreground,
      default: $color.mutedForeground,
      ":hover": $color.foreground,
    },
    display: "inline-flex",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    transitionDuration: $duration.fast,
    transitionProperty: "color, border-color",
    transitionTimingFunction: $easing.standard,
    whiteSpace: "nowrap",
    borderBottomColor: {
      "[data-status='active']": $color.foreground,
      default: "transparent",
    },
    borderBottomStyle: "solid",
    borderBottomWidth: 2,
    marginBottom: -1,
  },
});

const paddingTopStyles = stylex.create({
  base: {
    paddingTop: $spacing[10],
  },
  none: {},
});

type AppPageProps = Pick<
  useRender.ComponentProps<"section">,
  "children" | "render"
>;

/** Render it as a form when the whole page edits one thing, so the toolbar can hold the submit button. */
export function AppPage({ children, render }: AppPageProps) {
  return useRender({
    defaultTagName: "section",
    render,
    props: { children, ...stylex.props(styles.root) },
  });
}

interface AppPageBackLinkProps {
  children: React.ReactNode;
}

/** Goes up one level in the route tree, so it also works when a link opened the page. */
export function AppPageBackLink({ children }: AppPageBackLinkProps) {
  return (
    <div {...stylex.props(styles.header, styles.backLinkBar)}>
      <Button
        nativeButton={false}
        variant="ghost"
        render={
          <Link to="..">
            <Icons.ChevronLeft />
            {children}
          </Link>
        }
      />
    </div>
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
  /** "none" lines the content up with a panel beside it. */
  paddingTop?: "base" | "none";
}

export function AppPageContent({
  children,
  width,
  paddingTop = "base",
}: AppPageContentProps) {
  return (
    <div {...stylex.props(styles.scrollContainer)}>
      <div
        {...stylex.props(
          styles.content,
          paddingTopStyles[paddingTop],
          width === "narrow" && styles.contentNarrow,
          width === "wide" && styles.contentWide
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface AppPageToolbarProps {
  children: React.ReactNode;
}

/** A row below the header for actions on the page's content: view controls, the submit button, a panel toggle. */
export function AppPageToolbar({ children }: AppPageToolbarProps) {
  return <div {...stylex.props(styles.toolbar)}>{children}</div>;
}

interface AppPageBodyProps {
  children: React.ReactNode;
}

/** The area below the header and toolbar: the content, and a panel beside it. */
export function AppPageBody({ children }: AppPageBodyProps) {
  return <div {...stylex.props(styles.body)}>{children}</div>;
}

interface AppPageTabsProps {
  children: React.ReactNode;
  "aria-label": string;
}

export function AppPageTabs({
  children,
  "aria-label": ariaLabel,
}: AppPageTabsProps) {
  return (
    <nav aria-label={ariaLabel} {...stylex.props(styles.tabs)}>
      {children}
    </nav>
  );
}

type AppPageTabProps = Pick<
  useRender.ComponentProps<"a">,
  "children" | "render"
>;

export function AppPageTab({ children, render }: AppPageTabProps) {
  return useRender({
    defaultTagName: "a",
    render,
    props: {
      children,
      ...stylex.props(focusStyles.ring, styles.tab),
    },
  });
}
