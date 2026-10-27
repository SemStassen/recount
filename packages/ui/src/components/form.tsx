import { Form as FormPrimitive } from "@base-ui/react/form";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, StyleXProps } from "#base-props.ts";

interface FormProps extends BaseProps<FormPrimitive.Props>, StyleXProps {}

export function Form({ xstyle, ...props }: FormProps) {
  return <FormPrimitive {...props} {...stylex.props(xstyle)} />;
}

export { Form as FormPrimitive } from "@base-ui/react/form";
