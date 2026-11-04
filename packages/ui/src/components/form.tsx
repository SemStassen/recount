import { Form as FormPrimitive } from "@base-ui/react/form";

import type { BaseProps } from "#base-props.ts";

export { Form as FormPrimitive } from "@base-ui/react/form";

type FormProps = BaseProps<FormPrimitive.Props>;

export function Form(props: FormProps) {
  return <FormPrimitive {...props} />;
}
