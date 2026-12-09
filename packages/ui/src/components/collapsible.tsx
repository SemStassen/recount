import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { focusStyles } from "../mixins.stylex.ts";
import { $duration, $easing } from "../tokens.stylex.ts";

const styles = stylex.create({
  trigger: {
    margin: 0,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "inherit",
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: "inherit",
    textAlign: "start",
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
