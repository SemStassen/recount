import { useAtomSet } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

import { detailsSidebarAtom } from "#atoms/sidebar-controls.ts";
import type { SidebarControl } from "#atoms/sidebar-controls.ts";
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
  const setDetailsSidebar = useAtomSet(detailsSidebarAtom);

  useEffect(() => {
    const control: SidebarControl = {
      isOpen,
      setIsOpen: onOpenChange,
    };

    setDetailsSidebar(control);

    return () => {
      setDetailsSidebar((current) => (current === control ? null : current));
    };
  }, [setDetailsSidebar, isOpen, onOpenChange]);

  const label = isOpen ? "Close details sidebar" : "Open details sidebar";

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
