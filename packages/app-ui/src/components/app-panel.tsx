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
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: "auto" }}
          exit={{ width: 0 }}
          transition={motionTransitions.standard}
          {...stylex.props(styles.root)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface AppPanelToggleProps {
  isOpen: boolean;
  /** What the panel holds, in lower case: the button reads "Open properties" or "Close properties". */
  label: string;
  onOpenChange: (isOpen: boolean) => void;
}

export function AppPanelToggle({
  isOpen,
  label,
  onOpenChange,
}: AppPanelToggleProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={isOpen ? `Close ${label}` : `Open ${label}`}
      aria-expanded={isOpen}
      onClick={() => {
        onOpenChange(!isOpen);
      }}
    >
      <Icons.PanelRight />
    </Button>
  );
}
