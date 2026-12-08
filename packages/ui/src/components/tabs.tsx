import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import {
  $boxShadow,
  $color,
  $controlHeight,
  $duration,
  $easing,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
  $zIndex,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  list: {
    padding: $spacing[0.5],
    borderRadius: $radius.md,
    backgroundColor: $color.muted,
    display: "grid",
    gridAutoColumns: "1fr",
    gridAutoFlow: "column",
    position: "relative",
    zIndex: $zIndex.base,
  },
  tab: {
    borderRadius: $radius.sm,
    borderWidth: 0,
    paddingInline: $spacing[2.5],
    alignItems: "center",
    backgroundColor: "transparent",
    color: {
      "[data-active]": $color.foreground,
      default: $color.mutedForeground,
      ":hover": $color.foreground,
    },
    cursor: {
      "[data-disabled]": "not-allowed",
      default: "pointer",
    },
    display: "inline-flex",
    fontFamily: "inherit",
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    justifyContent: "center",
    opacity: {
      "[data-disabled]": 0.5,
      default: 1,
    },
    position: "relative",
    transitionDuration: $duration.fast,
    transitionProperty: "color",
    transitionTimingFunction: $easing.standard,
    userSelect: "none",
    whiteSpace: "nowrap",
    zIndex: 1,
    height: $controlHeight.sm,
  },
  indicator: {
    borderRadius: $radius.sm,
    backgroundColor: $color.background,
    boxShadow: $boxShadow.xs,
    pointerEvents: "none",
    position: "absolute",
    transform: "translateX(var(--active-tab-left))",
    transitionDuration: $duration.fast,
    transitionProperty: "transform, width",
    transitionTimingFunction: $easing.standard,
    zIndex: $zIndex.base,
    height: "var(--active-tab-height)",
    left: 0,
    top: "var(--active-tab-top)",
    width: "var(--active-tab-width)",
  },
  panel: {
    display: {
      "[data-hidden]": "none",
      default: "flex",
    },
    flexDirection: "column",
  },
});

// Base UI's Tabs.Root props aren't generic (value is `any`), so narrow them here for callers.
export interface TabsProps<Value extends string = string>
  extends
    Omit<
      BaseProps<TabsPrimitive.Root.Props>,
      "defaultValue" | "onValueChange" | "value"
    >,
    StyleXProps {
  defaultValue?: Value;
  value?: Value;
  onValueChange?: (
    value: Value,
    eventDetails: TabsPrimitive.Root.ChangeEventDetails
  ) => void;
}

export function Tabs<Value extends string = string>({
  xstyle,
  ...props
}: TabsProps<Value>) {
  return (
    <TabsPrimitive.Root {...props} {...stylex.props(styles.root, xstyle)} />
  );
}

export interface TabsListProps
  extends BaseProps<TabsPrimitive.List.Props>, StyleXProps {}

export function TabsList({ xstyle, ...props }: TabsListProps) {
  return (
    <TabsPrimitive.List {...props} {...stylex.props(styles.list, xstyle)} />
  );
}

export interface TabsTabProps
  extends BaseProps<TabsPrimitive.Tab.Props>, StyleXProps {}

export function TabsTab({ xstyle, ...props }: TabsTabProps) {
  return (
    <TabsPrimitive.Tab
      {...props}
      {...stylex.props(styles.tab, focusStyles.ring, xstyle)}
    />
  );
}

export interface TabsIndicatorProps
  extends BaseProps<TabsPrimitive.Indicator.Props>, StyleXProps {}

export function TabsIndicator({ xstyle, ...props }: TabsIndicatorProps) {
  return (
    <TabsPrimitive.Indicator
      {...props}
      {...stylex.props(styles.indicator, xstyle)}
    />
  );
}

export interface TabsPanelProps
  extends BaseProps<TabsPrimitive.Panel.Props>, StyleXProps {}

export function TabsPanel({ xstyle, ...props }: TabsPanelProps) {
  return (
    <TabsPrimitive.Panel
      {...props}
      {...stylex.props(styles.panel, focusStyles.ring, xstyle)}
    />
  );
}
