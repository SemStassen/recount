import { Fieldset as FieldsetPrimitive } from "@base-ui/react/fieldset";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    margin: 0,
    padding: 0,
    borderWidth: 0,
    gap: spacingVars[3],
    display: "grid",
    minWidth: 0,
  },
  legend: {
    padding: 0,
    color: colorVars.foreground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
    marginBottom: spacingVars[1],
  },
});

export function Fieldset(
  props: BasePropsWithChildren<FieldsetPrimitive.Root.Props>
) {
  return <FieldsetPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function FieldsetLegend(
  props: BasePropsWithChildren<FieldsetPrimitive.Legend.Props>
) {
  return (
    <FieldsetPrimitive.Legend {...props} {...stylex.props(styles.legend)} />
  );
}

export { Fieldset as FieldsetPrimitive } from "@base-ui/react/fieldset";
