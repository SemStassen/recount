import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  controlHeightVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  list: {
    padding: spacingVars[0.5],
    borderRadius: radiusVars.md,
    gap: spacingVars[0.5],
    alignItems: "center",
    backgroundColor: colorVars.muted,
    display: "inline-flex",
    position: "relative",
    minHeight: controlHeightVars.md,
  },
  tab: {
    borderRadius: radiusVars.sm,
    borderWidth: 0,
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: {
      "[data-selected]": colorVars.background,
      default: "transparent",
      ":hover": colorVars.secondaryHover,
    },
    color: {
      "[data-selected]": colorVars.foreground,
      default: colorVars.mutedForeground,
    },
    display: "inline-flex",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    position: "relative",
    zIndex: 1,
    height: 28,
  },
  indicator: {
    inset: 2,
    borderRadius: radiusVars.sm,
    backgroundColor: colorVars.background,
    boxShadow: boxShadowVars.sm,
    position: "absolute",
  },
  panel: {
    paddingBlock: spacingVars[3],
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
  },
});

export function Tabs(props: BasePropsWithChildren<TabsPrimitive.Root.Props>) {
  return <TabsPrimitive.Root {...props} />;
}

export function TabsList(
  props: BasePropsWithChildren<TabsPrimitive.List.Props>
) {
  return <TabsPrimitive.List {...props} {...stylex.props(styles.list)} />;
}

export function TabsTab(props: BasePropsWithChildren<TabsPrimitive.Tab.Props>) {
  return <TabsPrimitive.Tab {...props} {...stylex.props(styles.tab)} />;
}

export function TabsIndicator(props: BaseProps<TabsPrimitive.Indicator.Props>) {
  return (
    <TabsPrimitive.Indicator {...props} {...stylex.props(styles.indicator)} />
  );
}

export function TabsPanel(
  props: BasePropsWithChildren<TabsPrimitive.Panel.Props>
) {
  return <TabsPrimitive.Panel {...props} {...stylex.props(styles.panel)} />;
}

export { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
