import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { motionTransitions } from "@recount/ui/motion";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";

const styles = stylex.create({
  root: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
});

interface AppPanelProps {
  children: React.ReactNode;
  isOpen: boolean;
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
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function AppPanelToggle({ isOpen, onOpenChange }: AppPanelToggleProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={() => {
        onOpenChange(!isOpen);
      }}
    >
      <Icons.PanelRight />
    </Button>
  );
}
