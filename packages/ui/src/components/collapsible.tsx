import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import {
  $color,
  $duration,
  $easing,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  trigger: {
    borderRadius: $radius.sm,
    gap: $spacing[2],
    alignItems: "center",
    backgroundColor: "transparent",
    color: "inherit",
    cursor: "pointer",
    display: "flex",
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: "inherit",
    justifyContent: "space-between",
    textAlign: "start",
    width: "100%",
  },
  indicator: {
    color: $color.mutedForeground,
    flexShrink: 0,
    transform: {
      default: "rotate(-90deg)",
      [stylex.when.ancestor(":is([data-panel-open])")]: "rotate(0deg)",
    },
    transitionDuration: $duration.fast,
    transitionProperty: "transform",
    transitionTimingFunction: $easing.standard,
  },
  panel: {
    overflow: "hidden",
    opacity: {
      default: 1,
      ":is([data-starting-style], [data-ending-style])": 0,
    },
    transitionDuration: $duration.normal,
    transitionProperty: "height, opacity",
    transitionTimingFunction: $easing.standard,
    height: {
      default: "var(--collapsible-panel-height)",
      ":is([data-starting-style], [data-ending-style])": 0,
    },
  },
});

export interface CollapsibleProps
  extends BaseProps<CollapsiblePrimitive.Root.Props>, StyleXProps {}

export function Collapsible({ xstyle, ...props }: CollapsibleProps) {
  return <CollapsiblePrimitive.Root {...props} {...stylex.props(xstyle)} />;
}

export interface CollapsibleTriggerProps
  extends BaseProps<CollapsiblePrimitive.Trigger.Props>, StyleXProps {}

export function CollapsibleTrigger({
  xstyle,
  ...props
}: CollapsibleTriggerProps) {
  return (
    <CollapsiblePrimitive.Trigger
      {...props}
      {...stylex.props(
        stylex.defaultMarker(),
        styles.trigger,
        focusStyles.ring,
        xstyle
      )}
    />
  );
}

export function CollapsibleIndicator() {
  return <Icons.ChevronDown xstyle={styles.indicator} />;
}

export interface CollapsiblePanelProps
  extends BaseProps<CollapsiblePrimitive.Panel.Props>, StyleXProps {}

export function CollapsiblePanel({ xstyle, ...props }: CollapsiblePanelProps) {
  return (
    <CollapsiblePrimitive.Panel
      {...props}
      {...stylex.props(styles.panel, xstyle)}
    />
  );
}
