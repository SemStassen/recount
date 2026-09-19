import { Form as FormPrimitive } from "@base-ui/react/form";

import type { BaseProps } from "#/base-props.ts";

interface FormProps extends BaseProps<FormPrimitive.Props> {
  children?: React.ReactNode;
}

export function Form(props: FormProps) {
  return <FormPrimitive {...props} />;
}

export { Form as FormPrimitive } from "@base-ui/react/form";
