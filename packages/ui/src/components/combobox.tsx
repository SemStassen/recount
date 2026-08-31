import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import * as stylex from "@stylexjs/stylex";

import {
  boxShadowVars,
  colorVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "./../tokens.stylex.ts";
import { Icons } from "./icons.tsx";
import { Input } from "./input.tsx";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
    isolation: "isolate",
  },
  popup: {
    backgroundColor: colorVars.popover,
    borderStyle: "solid",
    borderWidth: "0.5px",
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    boxShadow: boxShadowVars.md,
  },
  item: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacingVars[2],
    overflow: "hidden",
    paddingInline: spacingVars[1.5],
  },
  itemChildren: {
    flex: "1",
  },
});

export const Combobox = ComboboxPrimitive.Root;

export const ComboboxTrigger = ComboboxPrimitive.Trigger;

export function ComboboxInput(props: ComboboxPrimitive.Input.Props) {
  return <ComboboxPrimitive.Input render={<Input />} {...props} />;
}

export interface ComboboxContentProps extends React.PropsWithChildren {
  side?: ComboboxPrimitive.Positioner.Props["side"];
  align?: ComboboxPrimitive.Positioner.Props["align"];
  sideOffset?: ComboboxPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: ComboboxPrimitive.Positioner.Props["alignOffset"];
}

export function ComboboxContent({
  children,
  side = "bottom",
  align = "center",
  sideOffset = 4,
  alignOffset = 0,
}: ComboboxContentProps) {
  return (
    <ComboboxPrimitive.Portal>
      <ComboboxPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...stylex.props(styles.positioner)}
      >
        <ComboboxPrimitive.Popup {...stylex.props(styles.popup)}>
          {children}
        </ComboboxPrimitive.Popup>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

export function ComboboxEmpty(props: ComboboxPrimitive.Empty.Props) {
  return <ComboboxPrimitive.Empty {...props} />;
}

export function ComboboxList(props: ComboboxPrimitive.List.Props) {
  return <ComboboxPrimitive.List {...props} />;
}

export function ComboboxItem({
  children,
  ...props
}: ComboboxPrimitive.Item.Props) {
  return (
    <ComboboxPrimitive.Item {...props} {...stylex.props(styles.item)}>
      <span {...stylex.props(styles.itemChildren)}>{children}</span>
      <ComboboxPrimitive.ItemIndicator render={<Icons.Check />} />
    </ComboboxPrimitive.Item>
  );
}

export { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
