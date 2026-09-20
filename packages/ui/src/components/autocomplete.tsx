import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  controlHeightVars,
  fontSizeVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";
import { Input } from "./input.tsx";

const styles = stylex.create({
  positioner: {
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[1],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    outline: "none",
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    maxHeight: 280,
    minWidth: 220,
    overflowY: "auto",
  },
  item: {
    borderRadius: radiusVars.md,
    paddingInline: spacingVars[2],
    alignItems: "center",
    backgroundColor: {
      "[data-highlighted]": colorVars.accent,
      default: "transparent",
      ":hover": colorVars.muted,
    },
    color: colorVars.popoverForeground,
    cursor: "default",
    display: "flex",
    fontSize: fontSizeVars.sm,
    minHeight: controlHeightVars.md,
  },
});

export const Autocomplete = AutocompletePrimitive.Root;

export function AutocompleteInput(
  props: BaseProps<AutocompletePrimitive.Input.Props>
) {
  return <AutocompletePrimitive.Input render={<Input />} {...props} />;
}

export function AutocompleteItem(
  props: BasePropsWithChildren<AutocompletePrimitive.Item.Props>
) {
  return (
    <AutocompletePrimitive.Item {...props} {...stylex.props(styles.item)} />
  );
}

export function AutocompleteEmpty(
  props: BasePropsWithChildren<AutocompletePrimitive.Empty.Props>
) {
  return (
    <AutocompletePrimitive.Empty {...props} {...stylex.props(styles.item)} />
  );
}

export interface AutocompleteContentProps {
  children?: React.ReactNode;
  side?: AutocompletePrimitive.Positioner.Props["side"];
  align?: AutocompletePrimitive.Positioner.Props["align"];
  sideOffset?: AutocompletePrimitive.Positioner.Props["sideOffset"];
}

export function AutocompleteContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 4,
}: AutocompleteContentProps) {
  return (
    <AutocompletePrimitive.Portal>
      <AutocompletePrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <AutocompletePrimitive.Popup {...stylex.props(styles.popup)}>
          <AutocompletePrimitive.List>{children}</AutocompletePrimitive.List>
        </AutocompletePrimitive.Popup>
      </AutocompletePrimitive.Positioner>
    </AutocompletePrimitive.Portal>
  );
}

export { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete";
