import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  item: {
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: 0,
    borderBottomWidth: 1,
  },
  header: {
    margin: 0,
  },
  trigger: {
    borderWidth: 0,
    paddingBlock: spacingVars[3],
    paddingInline: 0,
    alignItems: "center",
    backgroundColor: "transparent",
    color: colorVars.foreground,
    display: "flex",
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.medium,
    justifyContent: "space-between",
    textAlign: "start",
    width: "100%",
  },
  panel: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    paddingBottom: spacingVars[3],
  },
});

export function Accordion(
  props: BasePropsWithChildren<AccordionPrimitive.Root.Props>
) {
  return <AccordionPrimitive.Root {...props} />;
}

export function AccordionItem(
  props: BasePropsWithChildren<AccordionPrimitive.Item.Props>
) {
  return <AccordionPrimitive.Item {...props} {...stylex.props(styles.item)} />;
}

export function AccordionHeader(
  props: BasePropsWithChildren<AccordionPrimitive.Header.Props>
) {
  return (
    <AccordionPrimitive.Header {...props} {...stylex.props(styles.header)} />
  );
}

export function AccordionTrigger(
  props: BasePropsWithChildren<AccordionPrimitive.Trigger.Props>
) {
  return (
    <AccordionPrimitive.Trigger {...props} {...stylex.props(styles.trigger)} />
  );
}

export function AccordionPanel(
  props: BasePropsWithChildren<AccordionPrimitive.Panel.Props>
) {
  return (
    <AccordionPrimitive.Panel {...props} {...stylex.props(styles.panel)} />
  );
}

export { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
