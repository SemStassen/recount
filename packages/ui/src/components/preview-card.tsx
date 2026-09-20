import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[3],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    maxWidth: 320,
  },
});

export function PreviewCard(
  props: BasePropsWithChildren<PreviewCardPrimitive.Root.Props>
) {
  return <PreviewCardPrimitive.Root {...props} />;
}

export function PreviewCardTrigger(
  props: BasePropsWithChildren<PreviewCardPrimitive.Trigger.Props>
) {
  return <PreviewCardPrimitive.Trigger {...props} />;
}

export interface PreviewCardContentProps extends BaseProps<PreviewCardPrimitive.Popup.Props> {
  children?: React.ReactNode;
  side?: PreviewCardPrimitive.Positioner.Props["side"];
  align?: PreviewCardPrimitive.Positioner.Props["align"];
  sideOffset?: PreviewCardPrimitive.Positioner.Props["sideOffset"];
}

export function PreviewCardContent({
  side = "bottom",
  align = "center",
  sideOffset = 6,
  ...props
}: PreviewCardContentProps) {
  return (
    <PreviewCardPrimitive.Portal>
      <PreviewCardPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <PreviewCardPrimitive.Popup
          {...props}
          {...stylex.props(styles.popup)}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  );
}

export { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card";
