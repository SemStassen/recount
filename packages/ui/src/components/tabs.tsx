import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import * as stylex from "@stylexjs/stylex";
import { createContext, use } from "react";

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

export type TabsVariant = "default" | "ghost";

const TabsVariantContext = createContext<TabsVariant>("default");

const styles = stylex.create({
  root: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  list: {
    position: "relative",
    zIndex: $zIndex.base,
  },
  tab: {
    borderWidth: 0,
    paddingInline: $spacing[2.5],
    textDecoration: "none",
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
    fontWeight: $fontWeight.medium,
    justifyContent: "center",
    opacity: {
      "[data-disabled]": 0.5,
      default: 1,
    },
    position: "relative",
    transitionDuration: $duration.fast,
    transitionProperty: "background-color, color",
    transitionTimingFunction: $easing.standard,
    userSelect: "none",
    whiteSpace: "nowrap",
    zIndex: 1,
    height: $controlHeight.sm,
  },
  indicator: {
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

const listVariantStyles = stylex.create({
  default: {
    padding: $spacing[0.5],
    borderRadius: $radius.md,
    backgroundColor: $color.muted,
    display: "grid",
    gridAutoColumns: "1fr",
    gridAutoFlow: "column",
  },
  ghost: {
    gap: $spacing[1.5],
    alignItems: "center",
    backgroundColor: "transparent",
    display: "inline-flex",
    minWidth: 0,
  },
});

const tabVariantStyles = stylex.create({
  default: {
    borderRadius: $radius.sm,
    fontSize: $fontSize.sm,
  },
  ghost: {
    borderRadius: $radius.md,
    backgroundColor: {
      "[data-active]": "transparent",
      default: "transparent",
      ":hover": $color.muted,
    },
    fontSize: $fontSize.xs,
  },
});

const indicatorVariantStyles = stylex.create({
  default: {
    borderRadius: $radius.sm,
    backgroundColor: $color.background,
  },
  ghost: {
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.secondary,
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
  variant?: TabsVariant;
  defaultValue?: Value;
  value?: Value;
  onValueChange?: (
    value: Value,
    eventDetails: TabsPrimitive.Root.ChangeEventDetails
  ) => void;
}

export function Tabs<Value extends string = string>({
  variant = "default",
  xstyle,
  ...props
}: TabsProps<Value>) {
  return (
    <TabsVariantContext value={variant}>
      <TabsPrimitive.Root {...props} {...stylex.props(styles.root, xstyle)} />
    </TabsVariantContext>
  );
}

export interface TabsListProps
  extends BaseProps<TabsPrimitive.List.Props>, StyleXProps {}

export function TabsList({ xstyle, ...props }: TabsListProps) {
  const variant = use(TabsVariantContext);

  return (
    <TabsPrimitive.List
      {...props}
      {...stylex.props(styles.list, listVariantStyles[variant], xstyle)}
    />
  );
}

export interface TabsTabProps
  extends BaseProps<TabsPrimitive.Tab.Props>, StyleXProps {}

export function TabsTab({ xstyle, ...props }: TabsTabProps) {
  const variant = use(TabsVariantContext);

  return (
    <TabsPrimitive.Tab
      {...props}
      {...stylex.props(
        styles.tab,
        tabVariantStyles[variant],
        focusStyles.ring,
        xstyle
      )}
    />
  );
}

export interface TabsIndicatorProps
  extends BaseProps<TabsPrimitive.Indicator.Props>, StyleXProps {}

export function TabsIndicator({ xstyle, ...props }: TabsIndicatorProps) {
  const variant = use(TabsVariantContext);

  return (
    <TabsPrimitive.Indicator
      {...props}
      {...stylex.props(
        styles.indicator,
        indicatorVariantStyles[variant],
        xstyle
      )}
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
