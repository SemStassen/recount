import { useAtomSet } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import type { TooltipContentProps } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

import { ActionShortcut } from "#action/action-shortcut.tsx";
import { hotkeys } from "#action/hotkeys.ts";
import { detailsSidebarAtom } from "#atoms/details-sidebar.ts";
import type { DetailsSidebarControl } from "#atoms/details-sidebar.ts";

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

type TooltipPositionProps = Pick<
  TooltipContentProps,
  "align" | "alignOffset" | "side" | "sideOffset"
>;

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
    const control: DetailsSidebarControl = {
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
    <Tooltip>
      <TooltipTrigger
        render={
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
        }
      />
      <TooltipContent side="bottom" {...tooltip}>
        {label}
        <ActionShortcut hotkey={hotkeys.detailsSidebar} variant="tooltip" />
      </TooltipContent>
    </Tooltip>
  );
}
