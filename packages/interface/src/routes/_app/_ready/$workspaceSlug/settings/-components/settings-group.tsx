import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ComponentProps, ReactNode } from "react";

type SettingsGroupProps = BaseProps<ComponentProps<"div">> & StyleXProps;

export function SettingsGroup({ xstyle, ...props }: SettingsGroupProps) {
  return <div {...props} {...stylex.props(styles.group, xstyle)} />;
}

type SettingsGroupRowProps = BaseProps<ComponentProps<"div">> &
  StyleXProps & {
    label: ReactNode;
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
      <div {...stylex.props(styles.content)}>
        <div {...stylex.props(styles.label)}>{label}</div>
        {description != null && (
          <div {...stylex.props(styles.description)}>{description}</div>
        )}
      </div>
      {children}
    </div>
  );
}

const styles = stylex.create({
  group: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.xl,
    borderStyle: "solid",
    borderWidth: 1,
    paddingInline: spacingVars[4],
    backgroundColor: colorVars.card,
    color: colorVars.cardForeground,
  },
  row: {
    gap: spacingVars[4],
    paddingBlock: spacingVars[4],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    borderBottomColor: colorVars.border,
    borderBottomStyle: "solid",
    borderBottomWidth: { default: 1, ":last-child": 0 },
  },
  content: {
    gap: spacingVars[1],
    display: "flex",
    flexBasis: 240,
    flexDirection: "column",
    flexGrow: 1,
    minWidth: 0,
  },
  label: {
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    lineHeight: 1.4,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    lineHeight: 1.5,
  },
});
