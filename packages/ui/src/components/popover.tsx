import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import * as stylex from "@stylexjs/stylex";

import { zIndexVars } from "#/tokens.stylex.ts";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
    isolation: "isolate",
  },
});

export const Popover = PopoverPrimitive.Root;

export const PopoverTrigger = PopoverPrimitive.Trigger;

export interface PopoverContentProps extends React.PropsWithChildren {
  side?: PopoverPrimitive.Positioner.Props["side"];
  align?: PopoverPrimitive.Positioner.Props["align"];
  sideOffset?: PopoverPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: PopoverPrimitive.Positioner.Props["alignOffset"];
}

export function PopoverContent({
  children,
  side = "bottom",
  align = "center",
  sideOffset = 4,
  alignOffset = 0,
}: PopoverContentProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...stylex.props(styles.positioner)}
      >
        <PopoverPrimitive.Popup>{children}</PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

export function PopoverTitle(props: PopoverPrimitive.Title.Props) {
  return <PopoverPrimitive.Title {...props} />;
}

export function PopoverDescription(props: PopoverPrimitive.Description.Props) {
  return <PopoverPrimitive.Description {...props} />;
}

export { Popover as PopoverPrimitive } from "@base-ui/react/popover";
