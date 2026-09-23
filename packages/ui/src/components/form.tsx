import { Form as FormPrimitive } from "@base-ui/react/form";

import type { BaseProps } from "#/base-props.ts";

type FormProps = BaseProps<FormPrimitive.Props>;

export function Form(props: FormProps) {
  return <FormPrimitive {...props} />;
}

export { Form as FormPrimitive } from "@base-ui/react/form";
