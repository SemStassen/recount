import { useRender } from "@base-ui/react/use-render";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import {
  $color,
  $duration,
  $easing,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";

import { $appPage, $appPageHeader } from "./app-page.stylex.ts";

type AppPageProps = useRender.ComponentProps<"section">;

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
  body: {
    flex: 1,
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
  panel: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
  content: {
    marginInline: "auto",
    paddingInline: $spacing[4],
    minWidth: 0,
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

/** Render it as a form when the whole page edits one thing, so the toolbar can hold the submit button. */
export function AppPage({ render, ...props }: AppPageProps) {
  return useRender({
    defaultTagName: "section",
    render,
    props: { ...props, ...stylex.props(styles.root) },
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

interface AppPagePanelProps {
  children: React.ReactNode;
  /** Lets the toggle that opens the panel point at it with `aria-controls`. */
  id?: string;
  isOpen: boolean;
}

/** A panel at the end of the body that slides open and closed. */
export function AppPagePanel({ children, id, isOpen }: AppPagePanelProps) {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          id={id}
          initial={{ width: 0 }}
          animate={{ width: "auto" }}
          exit={{ width: 0 }}
          transition={motionTransitions.standard}
          {...stylex.props(styles.panel)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface AppPagePanelToggleProps {
  isOpen: boolean;
  /** What the panel holds, in lower case: the button reads "Open properties" or "Close properties". */
  label: string;
  onOpenChange: (isOpen: boolean) => void;
  panelId: string;
}

export function AppPagePanelToggle({
  isOpen,
  label,
  onOpenChange,
  panelId,
}: AppPagePanelToggleProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={isOpen ? `Close ${label}` : `Open ${label}`}
      aria-controls={panelId}
      aria-expanded={isOpen}
      onClick={() => {
        onOpenChange(!isOpen);
      }}
    >
      <Icons.PanelRight />
    </Button>
  );
}
