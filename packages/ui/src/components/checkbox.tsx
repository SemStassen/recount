import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckboxGroup as CheckboxGroupPrimitive } from "@base-ui/react/checkbox-group";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import { colorVars, radiusVars, spacingVars } from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  root: {
    borderColor: {
      "[data-checked]": colorVars.primary,
      "[data-indeterminate]": colorVars.primary,
      default: colorVars.input,
    },
    borderRadius: radiusVars.sm,
    borderStyle: "solid",
    borderWidth: 1,
    alignItems: "center",
    appearance: "none",
    backgroundColor: {
      "[data-checked]": colorVars.primary,
      "[data-indeterminate]": colorVars.primary,
      default: colorVars.background,
    },
    color: colorVars.primaryForeground,
    display: "inline-flex",
    flexShrink: 0,
    justifyContent: "center",
    outlineColor: {
      default: "transparent",
      ":focus-visible": colorVars.ring,
    },
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: 2,
    height: 16,
    width: 16,
  },
  group: {
    gap: spacingVars[2],
    display: "grid",
  },
});

export interface CheckboxProps extends BaseProps<CheckboxPrimitive.Root.Props> {
  children?: React.ReactNode;
}

export function Checkbox({ children, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root {...props} {...stylex.props(styles.root)}>
      <CheckboxPrimitive.Indicator>
        {children ?? <Icons.Check />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export function CheckboxGroup(
  props: BasePropsWithChildren<CheckboxGroupPrimitive.Props>
) {
  return <CheckboxGroupPrimitive {...props} {...stylex.props(styles.group)} />;
}

export { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
