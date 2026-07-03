import { Button as ButtonPrimitive } from "@base-ui/react/button";

type ButtonProps = ButtonPrimitive.Props;

export function Button(props: ButtonProps) {
  return <ButtonPrimitive {...props} />;
}
