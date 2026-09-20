import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  trigger: {
    padding: 0,
    borderWidth: 0,
    gap: spacingVars[2],
    alignItems: "center",
    backgroundColor: "transparent",
    color: colorVars.foreground,
    display: "flex",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
  },
  panel: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    paddingBlockStart: spacingVars[2],
  },
});

export function Collapsible(
  props: BasePropsWithChildren<CollapsiblePrimitive.Root.Props>
) {
  return <CollapsiblePrimitive.Root {...props} />;
}

export function CollapsibleTrigger(
  props: BasePropsWithChildren<CollapsiblePrimitive.Trigger.Props>
) {
  return (
    <CollapsiblePrimitive.Trigger
      {...props}
      {...stylex.props(styles.trigger)}
    />
  );
}

export function CollapsiblePanel(
  props: BasePropsWithChildren<CollapsiblePrimitive.Panel.Props>
) {
  return (
    <CollapsiblePrimitive.Panel {...props} {...stylex.props(styles.panel)} />
  );
}

export { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
