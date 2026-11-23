import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";

import type { BaseProps } from "#base-props.ts";

type AlertDialogProps = BaseProps<AlertDialogPrimitive.Root.Props>;

export function AlertDialog(props: AlertDialogProps) {
  return <AlertDialogPrimitive.Root {...props} />;
}
