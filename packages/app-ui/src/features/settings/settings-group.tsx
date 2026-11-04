import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import { motionTransitions } from "@recount/ui/motion";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { AnimatePresence, motion } from "motion/react";
import type { ComponentProps, ReactNode } from "react";

type SettingsGroupProps = BaseProps<ComponentProps<"div">> & StyleXProps;

const styles = stylex.create({
  group: {
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    paddingInline: $spacing[4],
    backgroundColor: $color.card,
    color: $color.cardForeground,
  },
  row: {
    gap: $spacing[4],
    paddingBlock: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: { default: 1, ":first-child": 0 },
  },
  collapsible: {
    overflow: "hidden",
  },
  collapsibleDivider: {
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
  },
  content: {
    gap: $spacing[1],
    display: "flex",
    flexBasis: 240,
    flexDirection: "column",
    flexGrow: 1,
    minWidth: 0,
  },
  label: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    lineHeight: 1.4,
  },
  description: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    lineHeight: 1.5,
  },
});

export function SettingsGroup({ xstyle, ...props }: SettingsGroupProps) {
  return <div {...props} {...stylex.props(styles.group, xstyle)} />;
}

type SettingsGroupRowProps = BaseProps<ComponentProps<"div">> &
  StyleXProps & {
    icon?: ReactNode;
    label?: ReactNode;
    description?: ReactNode;
  };

/** Controls supplied as children still need their own accessible labels. */
export function SettingsGroupRow({
  icon,
  label,
  description,
  children,
  xstyle,
  ...props
}: SettingsGroupRowProps) {
  return (
    <div {...props} {...stylex.props(styles.row, xstyle)}>
      {icon}
      {(label != null || description != null) && (
        <div {...stylex.props(styles.content)}>
          {label != null && <div {...stylex.props(styles.label)}>{label}</div>}
          {description != null && (
            <div {...stylex.props(styles.description)}>{description}</div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

/** Shows rows only while `open`, with a height animation. */
interface SettingsGroupCollapsibleProps {
  open: boolean;
  children: ReactNode;
}

export function SettingsGroupCollapsible({
  open,
  children,
}: SettingsGroupCollapsibleProps) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0 }}
          animate={{ height: "auto" }}
          exit={{ height: 0 }}
          transition={motionTransitions.standard}
          {...stylex.props(styles.collapsible)}
        >
          {/* The divider is inside the clipped element, so it closes with the rows instead of
              disappearing in one step when they unmount. */}
          <div {...stylex.props(styles.collapsibleDivider)}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
