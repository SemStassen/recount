import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps, ReactNode } from "react";

type SettingsGroupProps = BaseProps<ComponentProps<"div">> & StyleXProps;

export function SettingsGroup({ xstyle, ...props }: SettingsGroupProps) {
  return <div {...props} {...stylex.props(styles.group, xstyle)} />;
}

type SettingsGroupRowProps = BaseProps<ComponentProps<"div">> &
  StyleXProps & {
    label?: ReactNode;
    description?: ReactNode;
  };

/** Controls supplied as children still need their own accessible labels. */
export function SettingsGroupRow({
  label,
  description,
  children,
  xstyle,
  ...props
}: SettingsGroupRowProps) {
  return (
    <div {...props} {...stylex.props(styles.row, xstyle)}>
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
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: { default: 1, ":last-child": 0 },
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
