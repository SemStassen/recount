import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";

import type { BaseProps } from "#base-props.ts";

export const createAlertDialogHandle = AlertDialogPrimitive.createHandle;

type AlertDialogProps<Payload> = BaseProps<
  AlertDialogPrimitive.Root.Props<Payload>
>;

export function AlertDialog<Payload>(props: AlertDialogProps<Payload>) {
  return <AlertDialogPrimitive.Root {...props} />;
}
