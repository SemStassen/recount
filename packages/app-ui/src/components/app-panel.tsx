import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";

import { bindAction } from "#action/action.ts";
import { useOnScreenSectionAction } from "#action/on-screen-actions.ts";
import { toggleDetailsSidebarAction } from "#action/sidebar-actions.ts";
import { ShortcutTooltip } from "#components/shortcut-tooltip.tsx";
import type { TooltipPositionProps } from "#components/shortcut-tooltip.tsx";
import { hotkeys } from "#lib/hotkeys.ts";

const styles = stylex.create({
  root: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
});

interface AppPanelProps {
  readonly children: React.ReactNode;
  readonly isOpen: boolean;
}

/** A panel at the end of `AppPageBody` that slides open and closed. */
export function AppPanel({ children, isOpen }: AppPanelProps) {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.aside
          initial={{ width: 0 }}
          animate={{ width: "auto" }}
          exit={{ width: 0 }}
          transition={motionTransitions.standard}
          {...stylex.props(styles.root)}
        >
          {children}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

interface AppPanelToggleProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly tooltip?: TooltipPositionProps | undefined;
}

export function AppPanelToggle({
  isOpen,
  onOpenChange,
  tooltip,
}: AppPanelToggleProps) {
  const toggleAction = useMemo(
    () => bindAction(toggleDetailsSidebarAction, isOpen),
    [isOpen]
  );

  useOnScreenSectionAction("navigation", toggleAction);

  const label = toggleDetailsSidebarAction.label(isOpen).full;

  return (
    <ShortcutTooltip
      label={label}
      hotkey={hotkeys.detailsSidebar}
      side="bottom"
      {...tooltip}
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        onClick={() => {
          onOpenChange(!isOpen);
        }}
      >
        <Icons.PanelRight />
      </Button>
    </ShortcutTooltip>
  );
}
